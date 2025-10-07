# Laminar CDK - Quick Start Guide

Get your Laminar platform running on AWS Fargate in under 30 minutes!

## TL;DR

```bash
# Install dependencies
npm install

# Generate secure secrets
npm run generate-secrets > secrets.json

# Edit secrets.json and add your AWS credentials

# Bootstrap CDK (first time only)
npx cdk bootstrap

# Deploy
npm run deploy

# After deployment, update secrets in AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id laminar/app-secrets \
  --secret-string file://secrets.json \
  --region us-east-1

# Access your application (use URLs from deployment output)
```

## Step-by-Step

### 1. Prerequisites

- Node.js 18+ installed
- AWS CLI configured with credentials
- AWS account with admin permissions (or sufficient permissions for ECS, VPC, EFS, etc.)

### 2. Install Dependencies

```bash
cd cdk
npm install
```

This will install AWS CDK and all required packages.

### 3. Configure AWS Credentials

```bash
# If not already configured
aws configure

# Or export credentials
export AWS_ACCESS_KEY_ID=your-access-key
export AWS_SECRET_ACCESS_KEY=your-secret-key
export AWS_DEFAULT_REGION=us-east-1
```

### 4. Generate Secrets

```bash
npm run generate-secrets > secrets.json
```

This creates a `secrets.json` file with securely generated passwords and keys.

**IMPORTANT**: Edit `secrets.json` and update these values:
- `AWS_ACCESS_KEY_ID` - Your AWS access key for S3 operations
- `AWS_SECRET_ACCESS_KEY` - Your AWS secret key for S3 operations
- `S3_TRACE_PAYLOADS_BUCKET` - Your S3 bucket name for storing trace payloads

### 5. Bootstrap CDK (First Time Only)

If this is your first time using CDK in this AWS account/region:

```bash
npx cdk bootstrap
```

This creates the necessary S3 bucket and IAM roles for CDK deployments.

### 6. Review What Will Be Created

```bash
npm run synth
```

This generates CloudFormation templates in the `cdk.out/` directory. Review them if you want to see what will be created.

### 7. Deploy

```bash
npm run deploy
```

This will:
1. Show you a preview of changes
2. Ask for confirmation (type 'y')
3. Deploy all resources (~15-20 minutes)
4. Show outputs with URLs and resource IDs

**Save the output URLs!** You'll need them to access your application.

### 8. Update Secrets in AWS

After deployment, update the secrets in AWS Secrets Manager with the secure values you generated:

```bash
aws secretsmanager update-secret \
  --secret-id laminar/app-secrets \
  --secret-string file://secrets.json \
  --region us-east-1
```

### 9. Restart Services

Restart all ECS services to pick up the new secrets:

```bash
for service in frontend app-server postgres clickhouse redis rabbitmq; do
  aws ecs update-service \
    --cluster laminar-cluster \
    --service $service \
    --force-new-deployment \
    --region us-east-1
done
```

### 10. Access Your Application

Use the URLs from the deployment output:

```bash
# Frontend URL
http://lamin-Front-XXXXXXXXXXXX.us-east-1.elb.amazonaws.com

# App Server URL
http://lamin-AppSe-XXXXXXXXXXXX.us-east-1.elb.amazonaws.com
```

Open the Frontend URL in your browser!

## What Was Created?

Your deployment includes:

- **VPC** with public and private subnets
- **ECS Cluster** on Fargate
- **6 Containerized Services**:
  - Frontend (Next.js) - 2 vCPU, 4 GB RAM
  - App Server (with nginx) - 2 vCPU, 8 GB RAM
  - PostgreSQL - 2 vCPU, 4 GB RAM + 20 GB EFS storage
  - ClickHouse - 2 vCPU, 4 GB RAM + 50 GB EFS storage
  - Redis - 0.25 vCPU, 1 GB RAM
  - RabbitMQ - 4 vCPU, 4 GB RAM + 5 GB EFS storage
- **Load Balancers**:
  - Application Load Balancer (for frontend)
  - Network Load Balancer (for app server)
- **Service Discovery** via AWS Cloud Map
- **Secrets Manager** for secure credential storage
- **CloudWatch Logs** for all services

## Cost Estimate

Approximate monthly costs (us-east-1):

- Fargate: ~$250-300/month
- Load Balancers: ~$50/month
- EFS: ~$10-20/month
- Other (CloudWatch, Secrets Manager, etc.): ~$10-20/month

**Total: ~$320-380/month**

## Common Issues

### "Insufficient Fargate vCPU quota"

Request a quota increase in AWS Service Quotas console:
- Service: AWS Fargate
- Quota: Fargate On-Demand vCPU resource count
- Requested value: 20 or more

### "Service failed to start"

Check CloudWatch Logs:
```bash
aws logs tail /aws/ecs/LaminarStack-AppServerTaskDef --follow
```

Common causes:
- Invalid secrets in Secrets Manager
- Network connectivity issues
- Insufficient memory/CPU

### "Cannot connect to database"

Services need a few minutes to fully start. Wait 5-10 minutes after deployment before testing.

### "503 Service Unavailable"

The load balancer health checks are failing. Check:
1. Target health in the load balancer console
2. CloudWatch Logs for the service
3. Security group rules

## Next Steps

1. **Set up a custom domain**: Use Route 53 and ACM for SSL/TLS
2. **Enable monitoring**: Create CloudWatch dashboards and alarms
3. **Configure auto-scaling**: Set up auto-scaling policies for services
4. **Backup strategy**: Enable EFS backups or migrate to managed services (RDS, ElastiCache)
5. **Security hardening**: Update secrets, enable WAF, implement proper IAM roles

## Need Help?

- **Detailed Guide**: See [DEPLOYMENT.md](./DEPLOYMENT.md)
- **Full Documentation**: See [README.md](./README.md)
- **CDK Issues**: Check [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- **Application Issues**: Check the Laminar repository

## Cleanup

To delete all resources:

```bash
npm run destroy
```

**Note**: EFS file systems are retained by default to prevent data loss. Delete them manually if needed.

## Tips

1. **Save your secrets.json securely** - You'll need it for updates
2. **Don't commit secrets.json** - It's already in .gitignore
3. **Monitor costs** - Set up AWS Budgets to track spending
4. **Use staging environment** - Deploy to a separate account for testing
5. **Keep CDK updated** - Run `npm update` regularly

Happy deploying! 🚀


