# Laminar CDK Deployment Guide

This guide walks you through deploying the Laminar platform to AWS Fargate using AWS CDK.

## Prerequisites

### 1. AWS Account Setup

- AWS Account with sufficient permissions (Administrator recommended for first deployment)
- AWS CLI installed and configured
- Sufficient service quotas for:
  - Fargate vCPUs (at least 20 vCPUs)
  - Elastic IPs (at least 2)
  - VPC resources

### 2. Local Development Environment

```bash
# Install Node.js (v18 or later)
node --version

# Install AWS CLI
aws --version

# Configure AWS credentials
aws configure
```

### 3. Install CDK CLI (Optional but Recommended)

```bash
npm install -g aws-cdk
cdk --version
```

## Step-by-Step Deployment

### Step 1: Install Dependencies

```bash
cd cdk
npm install
```

### Step 2: Bootstrap CDK (First Time Only)

Bootstrap CDK in your AWS account and region:

```bash
# Replace with your account ID and region
export CDK_DEFAULT_ACCOUNT=123456789012
export CDK_DEFAULT_REGION=us-east-1

# Bootstrap
npx cdk bootstrap aws://$CDK_DEFAULT_ACCOUNT/$CDK_DEFAULT_REGION
```

### Step 3: Review the Infrastructure

Synthesize the CloudFormation template to review what will be created:

```bash
npm run synth
```

This generates CloudFormation templates in `cdk.out/` directory.

### Step 4: Deploy the Stack

```bash
npm run deploy
```

Or if you have CDK CLI installed:

```bash
cdk deploy
```

The deployment will:
1. Show you a list of security-sensitive changes
2. Ask for confirmation (type 'y' to proceed)
3. Take approximately 15-20 minutes to complete

### Step 5: Note the Outputs

After successful deployment, you'll see outputs like:

```
Outputs:
LaminarStack.FrontendURL = http://lamin-Front-XXXXXXXXXXXX-1234567890.us-east-1.elb.amazonaws.com
LaminarStack.AppServerURL = http://lamin-AppSe-XXXXXXXXXXXX-1234567890.us-east-1.elb.amazonaws.com
LaminarStack.SecretsManagerArn = arn:aws:secretsmanager:us-east-1:123456789012:secret:laminar/app-secrets-XXXXXX
LaminarStack.ClusterName = laminar-cluster
LaminarStack.VpcId = vpc-0123456789abcdef0
```

**Save these outputs!** You'll need them for configuration.

## Post-Deployment Configuration

### Step 1: Update Secrets

The deployment creates default secrets that should be updated for security:

#### Option A: Using AWS Console

1. Go to AWS Secrets Manager in the AWS Console
2. Find the secret named `laminar/app-secrets`
3. Click "Retrieve secret value"
4. Click "Edit"
5. Update the following values:
   - `NEXTAUTH_SECRET` - Generate a random 32+ character string
   - `POSTGRES_PASSWORD` - Generate a strong password
   - `CLICKHOUSE_PASSWORD` - Generate a strong password
   - `RABBITMQ_DEFAULT_PASS` - Generate a strong password
   - `RABBITMQ_ERLANG_COOKIE` - Generate a random string
   - `AEAD_SECRET_KEY` - Generate a 64-character hex string
   - `SHARED_SECRET_TOKEN` - Generate a 64-character hex string
   - `AWS_ACCESS_KEY_ID` - Your AWS access key for S3
   - `AWS_SECRET_ACCESS_KEY` - Your AWS secret key for S3
   - `S3_TRACE_PAYLOADS_BUCKET` - Your S3 bucket name

6. Save the secret

#### Option B: Using AWS CLI

Create a file `secrets.json` with your values:

```json
{
  "NEXTAUTH_SECRET": "your-generated-secret",
  "RABBITMQ_ERLANG_COOKIE": "your-rabbitmq-cookie",
  "RABBITMQ_DEFAULT_USER": "admin",
  "RABBITMQ_DEFAULT_PASS": "your-rabbitmq-password",
  "RABBITMQ_URL": "amqp://admin:your-rabbitmq-password@rabbitmq.laminar.local:5672",
  "CLICKHOUSE_USER": "default",
  "CLICKHOUSE_PASSWORD": "your-clickhouse-password",
  "CLICKHOUSE_URL": "http://clickhouse.laminar.local:8123",
  "POSTGRES_USER": "lmnr",
  "POSTGRES_PASSWORD": "your-postgres-password",
  "POSTGRES_DB": "lmnr",
  "DATABASE_URL": "postgresql://lmnr:your-postgres-password@postgres.laminar.local:5432/lmnr",
  "AEAD_SECRET_KEY": "your-64-char-hex-key",
  "SHARED_SECRET_TOKEN": "your-64-char-hex-key",
  "AWS_ACCESS_KEY_ID": "your-aws-key",
  "AWS_SECRET_ACCESS_KEY": "your-aws-secret",
  "S3_TRACE_PAYLOADS_BUCKET": "your-s3-bucket"
}
```

Update the secret:

```bash
aws secretsmanager update-secret \
  --secret-id laminar/app-secrets \
  --secret-string file://secrets.json \
  --region us-east-1
```

### Step 2: Restart Services

After updating secrets, restart all ECS services to pick up the new values:

```bash
# Get cluster name from outputs
CLUSTER_NAME="laminar-cluster"

# Restart each service
for service in frontend app-server postgres clickhouse redis rabbitmq; do
  aws ecs update-service \
    --cluster $CLUSTER_NAME \
    --service $service \
    --force-new-deployment \
    --region us-east-1
done
```

### Step 3: Update Frontend Configuration

Update the Frontend task definition to use the actual load balancer URL:

1. Get the Frontend ALB URL from the stack outputs
2. Go to ECS in AWS Console
3. Find the `frontend` task definition
4. Create a new revision
5. Update the `NEXTAUTH_URL` environment variable to your actual domain or ALB URL
6. Save and update the service to use the new revision

Or use AWS CLI:

```bash
# This is more complex and requires updating the entire task definition
# It's easier to use the console for this one-time change
```

### Step 4: Set Up Custom Domain (Optional)

#### Create a Route 53 Hosted Zone

```bash
aws route53 create-hosted-zone \
  --name laminar.example.com \
  --caller-reference $(date +%s)
```

#### Request an ACM Certificate

```bash
aws acm request-certificate \
  --domain-name laminar.example.com \
  --validation-method DNS \
  --region us-east-1
```

Follow the DNS validation process in the ACM console.

#### Update Load Balancers

1. Add HTTPS listener to the ALB
2. Attach the ACM certificate
3. Create Route 53 records pointing to the load balancers

## Verification

### Check Service Health

```bash
CLUSTER_NAME="laminar-cluster"

# List all services
aws ecs list-services --cluster $CLUSTER_NAME --region us-east-1

# Check service status
for service in frontend app-server postgres clickhouse redis rabbitmq; do
  echo "Checking $service..."
  aws ecs describe-services \
    --cluster $CLUSTER_NAME \
    --services $service \
    --region us-east-1 \
    --query 'services[0].{name:serviceName,desired:desiredCount,running:runningCount,status:status}'
done
```

### Check CloudWatch Logs

```bash
# List log groups
aws logs describe-log-groups \
  --log-group-name-prefix /aws/ecs/ \
  --region us-east-1

# Tail logs for a service (e.g., frontend)
aws logs tail /aws/ecs/LaminarStack-FrontendTaskDef --follow --region us-east-1
```

### Test the Application

```bash
# Get the URLs from stack outputs
FRONTEND_URL=$(aws cloudformation describe-stacks \
  --stack-name LaminarStack \
  --query 'Stacks[0].Outputs[?OutputKey==`FrontendURL`].OutputValue' \
  --output text \
  --region us-east-1)

APP_SERVER_URL=$(aws cloudformation describe-stacks \
  --stack-name LaminarStack \
  --query 'Stacks[0].Outputs[?OutputKey==`AppServerURL`].OutputValue' \
  --output text \
  --region us-east-1)

# Test frontend
curl -I $FRONTEND_URL

# Test app server health
curl -I $APP_SERVER_URL/health
```

## Monitoring

### CloudWatch Dashboards

Create a CloudWatch dashboard to monitor your services:

```bash
# This would require creating a dashboard JSON file
# See AWS CloudWatch documentation for details
```

### Set Up Alarms

```bash
# Example: CPU utilization alarm for app-server
aws cloudwatch put-metric-alarm \
  --alarm-name laminar-app-server-cpu-high \
  --alarm-description "Alert when app-server CPU is too high" \
  --metric-name CPUUtilization \
  --namespace AWS/ECS \
  --statistic Average \
  --period 300 \
  --evaluation-periods 2 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --dimensions Name=ServiceName,Value=app-server Name=ClusterName,Value=laminar-cluster \
  --region us-east-1
```

## Scaling

### Manual Scaling

```bash
# Scale frontend to 3 tasks
aws ecs update-service \
  --cluster laminar-cluster \
  --service frontend \
  --desired-count 3 \
  --region us-east-1
```

### Auto Scaling (Configure via Console or CLI)

Example auto-scaling configuration:

```bash
# Register scalable target
aws application-autoscaling register-scalable-target \
  --service-namespace ecs \
  --resource-id service/laminar-cluster/frontend \
  --scalable-dimension ecs:service:DesiredCount \
  --min-capacity 1 \
  --max-capacity 10 \
  --region us-east-1

# Create scaling policy
aws application-autoscaling put-scaling-policy \
  --service-namespace ecs \
  --resource-id service/laminar-cluster/frontend \
  --scalable-dimension ecs:service:DesiredCount \
  --policy-name frontend-cpu-scaling \
  --policy-type TargetTrackingScaling \
  --target-tracking-scaling-policy-configuration file://scaling-policy.json \
  --region us-east-1
```

## Backup and Disaster Recovery

### EFS Backups

```bash
# Enable automatic backups for EFS
aws efs put-backup-policy \
  --file-system-id fs-XXXXXXXXX \
  --backup-policy Status=ENABLED \
  --region us-east-1
```

### Database Backups

Consider migrating to managed services for production:
- PostgreSQL → Amazon RDS
- Redis → Amazon ElastiCache
- RabbitMQ → Amazon MQ

These provide automatic backups and point-in-time recovery.

## Troubleshooting

### Services Not Starting

1. Check CloudWatch Logs for errors
2. Verify secrets are correctly configured
3. Check security group rules
4. Verify EFS mount points are accessible

### Connection Issues

```bash
# Check security groups
aws ec2 describe-security-groups \
  --filters "Name=group-name,Values=*Laminar*" \
  --region us-east-1

# Check service discovery
aws servicediscovery list-services --region us-east-1
```

### High Costs

1. Check Fargate task counts (ensure no runaway scaling)
2. Review EFS usage
3. Check CloudWatch Logs retention
4. Review NAT Gateway data transfer

## Clean Up

To delete all resources:

```bash
# Delete the stack
npm run destroy

# Or with CDK CLI
cdk destroy

# Manually delete EFS file systems (they are retained by default)
aws efs describe-file-systems --region us-east-1
aws efs delete-file-system --file-system-id fs-XXXXXXXXX --region us-east-1

# Delete CloudWatch log groups
aws logs describe-log-groups --log-group-name-prefix /aws/ecs/ --region us-east-1
aws logs delete-log-group --log-group-name /aws/ecs/... --region us-east-1
```

## Production Best Practices

1. **Use RDS instead of containerized PostgreSQL**
   - Better backup/restore capabilities
   - Automated maintenance
   - Read replicas for scaling

2. **Use ElastiCache instead of containerized Redis**
   - Better performance
   - Automatic failover
   - Managed updates

3. **Use Amazon MQ instead of containerized RabbitMQ**
   - Managed service
   - Automatic failover
   - Built-in monitoring

4. **Enable HTTPS**
   - Use ACM for SSL/TLS certificates
   - Redirect HTTP to HTTPS
   - Enable HTTP/2

5. **Implement proper monitoring**
   - CloudWatch dashboards
   - CloudWatch alarms
   - X-Ray tracing
   - VPC Flow Logs

6. **Security hardening**
   - Use AWS WAF for application firewall
   - Enable GuardDuty for threat detection
   - Implement secrets rotation
   - Use IAM roles instead of access keys

7. **Cost optimization**
   - Use Savings Plans or Reserved Capacity
   - Implement auto-scaling
   - Review and optimize resource sizes
   - Use S3 lifecycle policies

8. **Disaster recovery**
   - Multi-region deployment
   - Regular backup testing
   - Documented runbooks
   - RTO/RPO targets

## Support

For issues with:
- **CDK deployment**: Check CDK documentation or create an issue in the repository
- **AWS services**: Contact AWS Support
- **Laminar application**: Check Laminar documentation or repository

## Additional Resources

- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [Amazon ECS Documentation](https://docs.aws.amazon.com/ecs/)
- [AWS Fargate Documentation](https://docs.aws.amazon.com/fargate/)
- [AWS EFS Documentation](https://docs.aws.amazon.com/efs/)
- [AWS Secrets Manager Documentation](https://docs.aws.amazon.com/secretsmanager/)


