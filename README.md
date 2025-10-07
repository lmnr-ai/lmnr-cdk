# Laminar CDK Deployment

> AWS CDK deployment for the Laminar platform on Amazon ECS Fargate

This directory contains TypeScript-based AWS CDK code to deploy the complete Laminar platform on AWS Fargate, providing a fully managed, serverless container deployment.

## 🚀 Quick Start

**New to this deployment?** Start here:

1. **[QUICKSTART.md](./QUICKSTART.md)** - Get up and running in 30 minutes
2. **[DEPLOYMENT.md](./DEPLOYMENT.md)** - Comprehensive deployment guide
3. **[ARCHITECTURE.md](./ARCHITECTURE.md)** - Architecture details and comparison with Helm

```bash
# Install dependencies
npm install

# Generate secure secrets
npm run generate-secrets > secrets.json

# Deploy to AWS
npm run deploy
```

## 📋 Table of Contents

- [Architecture Overview](#architecture-overview)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Post-Deployment](#post-deployment)
- [Monitoring](#monitoring)
- [Scaling](#scaling)
- [Cost Estimation](#cost-estimation)
- [Troubleshooting](#troubleshooting)
- [Production Considerations](#production-considerations)
- [Documentation](#documentation)

## Architecture Overview

The deployment creates the following AWS resources:

### Compute
- **ECS Cluster** on Fargate for container orchestration
- **6 ECS Services**:
  - Frontend (Next.js app)
  - App Server (with nginx sidecar)
  - PostgreSQL
  - ClickHouse
  - Redis (Valkey)
  - RabbitMQ

### Networking
- **VPC** with public and private subnets across 2 availability zones
- **Application Load Balancer** (ALB) for frontend (internet-facing)
- **Network Load Balancer** (NLB) for app server (internet-facing)
- **Cloud Map** for service discovery (private DNS)
- **Security Groups** for network isolation between services

### Storage
- **EFS File Systems** for persistent storage:
  - PostgreSQL data
  - ClickHouse data
  - RabbitMQ data

### Security
- **AWS Secrets Manager** for storing sensitive credentials and configuration
- **IAM Roles** with least-privilege access
- **Encrypted EFS** file systems
- **Private subnets** for database and internal services

## Features

✅ **Fully Managed**: Serverless container deployment with AWS Fargate  
✅ **Infrastructure as Code**: TypeScript-based CDK for version control and repeatability  
✅ **High Availability**: Multi-AZ deployment with automatic failover  
✅ **Secure by Default**: AWS Secrets Manager, encrypted EFS, VPC isolation  
✅ **Auto-scaling Ready**: Built-in integration with Application Auto Scaling  
✅ **Monitoring**: CloudWatch Logs and metrics for all services  
✅ **Service Discovery**: AWS Cloud Map for internal service communication  
✅ **Load Balanced**: ALB for frontend, NLB for app server  

## What Gets Deployed?

- **6 Containerized Services**: Frontend, App Server, PostgreSQL, ClickHouse, Redis, RabbitMQ
- **VPC**: Public and private subnets across 2 availability zones
- **EFS**: Persistent storage for PostgreSQL, ClickHouse, and RabbitMQ
- **Load Balancers**: Application Load Balancer (frontend) and Network Load Balancer (app server)
- **Security**: Secrets Manager, security groups, encrypted storage
- **Observability**: CloudWatch Logs with 1-week retention

## Prerequisites

1. **AWS Account** with appropriate permissions (Administrator recommended for first deployment)
2. **AWS CLI** configured with valid credentials
3. **Node.js** version 18 or later
4. **npm** or **yarn** package manager
5. **Sufficient AWS Service Quotas**:
   - Fargate vCPUs: at least 20
   - Elastic IPs: at least 2
   - VPC resources: default limits are usually sufficient

## Installation

1. Install dependencies:

```bash
npm install
```

2. Bootstrap CDK (if not already done for your account/region):

```bash
npx cdk bootstrap aws://ACCOUNT-NUMBER/REGION
```

## Configuration

### Secrets

Before deploying, you should update the secrets in AWS Secrets Manager or modify the secret values in `lib/laminar-stack.ts`:

- `NEXTAUTH_SECRET` - NextAuth secret key
- `RABBITMQ_ERLANG_COOKIE` - RabbitMQ Erlang cookie
- `RABBITMQ_DEFAULT_USER` - RabbitMQ admin username
- `RABBITMQ_DEFAULT_PASS` - RabbitMQ admin password
- `CLICKHOUSE_USER` - ClickHouse username
- `CLICKHOUSE_PASSWORD` - ClickHouse password
- `POSTGRES_USER` - PostgreSQL username
- `POSTGRES_PASSWORD` - PostgreSQL password
- `POSTGRES_DB` - PostgreSQL database name
- `AEAD_SECRET_KEY` - AEAD encryption key
- `SHARED_SECRET_TOKEN` - Shared secret token
- `AWS_ACCESS_KEY_ID` - AWS access key for S3
- `AWS_SECRET_ACCESS_KEY` - AWS secret key for S3
- `S3_TRACE_PAYLOADS_BUCKET` - S3 bucket name for trace payloads

### Environment Variables

You can customize the deployment by setting environment variables or modifying the stack parameters:

- `CDK_DEFAULT_ACCOUNT` - AWS account ID (auto-detected)
- `CDK_DEFAULT_REGION` - AWS region (default: us-east-1)

### Frontend URL

Update the `NEXTAUTH_URL` in the Frontend service configuration with your actual frontend URL after deployment.

## Deployment

### Synthesize CloudFormation Template

Preview the CloudFormation template:

```bash
npm run synth
```

### View Changes

See what will be deployed:

```bash
npm run diff
```

### Deploy

Deploy the stack:

```bash
npm run deploy
```

Or with CDK CLI:

```bash
cdk deploy
```

The deployment will take approximately 15-20 minutes. After successful deployment, you'll see outputs including:

- Frontend URL (ALB DNS name)
- App Server URL (NLB DNS name)
- Secrets Manager ARN
- ECS Cluster Name
- VPC ID

## Post-Deployment

### Update Secrets

After deployment, update the secrets in AWS Secrets Manager:

```bash
aws secretsmanager update-secret \
  --secret-id laminar/app-secrets \
  --secret-string file://secrets.json
```

### Update Frontend URL

Update the `NEXTAUTH_URL` environment variable in the Frontend ECS task definition with the actual ALB URL.

### Access the Application

- Frontend: Use the Frontend URL from the stack outputs
- App Server API: Use the App Server URL from the stack outputs (only `/v1/*` endpoints are accessible)

## Resource Sizing

The deployment uses the following resource allocations:

| Service | CPU | Memory | Storage |
|---------|-----|--------|---------|
| Frontend | 2048 (2 vCPU) | 4 GB | - |
| App Server | 2048 (2 vCPU) | 8 GB | - |
| PostgreSQL | 2048 (2 vCPU) | 4 GB | 20 GB (EFS) |
| ClickHouse | 2048 (2 vCPU) | 4 GB | 50 GB (EFS) |
| Redis | 256 (0.25 vCPU) | 1 GB | - |
| RabbitMQ | 4096 (4 vCPU) | 4 GB | 5 GB (EFS) |

These can be adjusted in `lib/laminar-stack.ts` as needed.

## Cost Estimation

Approximate monthly costs (us-east-1):

- **Fargate**: ~$250-300/month (6 services running continuously)
- **Load Balancers**: ~$50/month (ALB + NLB)
- **EFS**: ~$10-20/month (depending on usage)
- **CloudWatch Logs**: ~$5-10/month
- **Secrets Manager**: ~$1/month
- **Data Transfer**: Variable depending on traffic

**Total estimated cost**: ~$320-380/month for a production deployment

## Monitoring

CloudWatch Logs are automatically configured for all services with 1-week retention. You can view logs in the AWS Console:

1. Navigate to CloudWatch > Log groups
2. Look for log groups prefixed with `/aws/ecs/`

## Scaling

To scale services, update the `desiredCount` in the service definitions in `lib/laminar-stack.ts`:

```typescript
const frontendService = new ecs.FargateService(this, 'FrontendService', {
  // ...
  desiredCount: 3, // Scale to 3 instances
});
```

Then redeploy:

```bash
npm run deploy
```

## Cleanup

To delete all resources:

```bash
npm run destroy
```

Or with CDK CLI:

```bash
cdk destroy
```

**Note**: EFS file systems are set to `RETAIN` by default to prevent accidental data loss. You'll need to manually delete them from the AWS Console if you want to remove all resources completely.

## Troubleshooting

### Services Not Starting

Check CloudWatch Logs for each service to see error messages.

### Connection Issues

Verify security group rules allow traffic between services:

```bash
aws ec2 describe-security-groups --group-ids <security-group-id>
```

### EFS Mount Issues

Ensure the task execution role has permissions to mount EFS:

```bash
aws ecs describe-task-definition --task-definition <task-def-arn>
```

## Differences from Helm Chart

The CDK deployment has some differences from the Helm chart:

1. **Service Discovery**: Uses AWS Cloud Map instead of Kubernetes DNS
2. **Persistent Storage**: Uses EFS instead of EBS volumes
3. **Load Balancing**: Uses AWS ALB/NLB instead of Kubernetes ingress
4. **Secrets**: Uses AWS Secrets Manager instead of Kubernetes secrets
5. **Nginx Configuration**: Currently embedded as environment variable (consider using EFS or custom image for production)

## Production Considerations

For production deployments, consider:

1. **Use a custom domain** with Route 53 and ACM for SSL/TLS
2. **Enable ALB access logs** for auditing
3. **Implement auto-scaling** policies for services
4. **Use RDS** for PostgreSQL instead of Fargate task
5. **Use ElastiCache** for Redis instead of Fargate task
6. **Use Amazon MQ** for RabbitMQ instead of Fargate task
7. **Implement backup strategies** for EFS
8. **Set up CloudWatch alarms** for monitoring
9. **Use parameter store or external secrets** for configuration
10. **Create separate stacks** for different environments (dev/staging/prod)

## Documentation

- **[QUICKSTART.md](./QUICKSTART.md)** - Quick start guide (30 minutes to deployment)
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - Comprehensive deployment guide with all details
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - Architecture details and Helm vs CDK comparison
- **[config.example.ts](./config.example.ts)** - Configuration examples for different environments

## Project Structure

```
cdk/
├── bin/
│   └── laminar.ts              # CDK app entry point
├── lib/
│   └── laminar-stack.ts        # Main stack definition
├── scripts/
│   └── generate-secrets.ts     # Secret generation utility
├── package.json                # Dependencies and scripts
├── tsconfig.json               # TypeScript configuration
├── cdk.json                    # CDK configuration
├── README.md                   # This file
├── QUICKSTART.md              # Quick start guide
├── DEPLOYMENT.md              # Deployment guide
├── ARCHITECTURE.md            # Architecture documentation
└── config.example.ts          # Configuration examples
```

## Available Scripts

```bash
npm run build          # Compile TypeScript to JavaScript
npm run watch          # Watch for changes and compile
npm run synth          # Synthesize CloudFormation template
npm run deploy         # Deploy stack to AWS
npm run destroy        # Delete stack from AWS
npm run diff           # Compare deployed stack with local changes
npm run generate-secrets  # Generate secure secrets
```

## Environment Variables

The following environment variables can be used to configure the deployment:

- `CDK_DEFAULT_ACCOUNT` - AWS account ID (auto-detected from AWS CLI)
- `CDK_DEFAULT_REGION` - AWS region (default: us-east-1)
- `AWS_PROFILE` - AWS CLI profile to use

## Security Best Practices

1. **Rotate Secrets**: Use the `generate-secrets` script to create new secrets
2. **Limit Access**: Use IAM policies to restrict access to resources
3. **Enable MFA**: Require MFA for sensitive operations
4. **Use VPN**: Access internal services only through VPN or bastion host
5. **Monitor Logs**: Set up CloudWatch alarms for suspicious activity
6. **Update Images**: Regularly update container images for security patches
7. **Backup Data**: Enable EFS backups and test restore procedures

## Comparison with Helm

| Feature | Helm/Kubernetes | CDK/Fargate |
|---------|----------------|-------------|
| Portability | ✅ Multi-cloud | ⚠️ AWS-only |
| Operational Overhead | ❌ High | ✅ Low |
| Cold Start | ✅ 5-10s | ⚠️ 30-60s |
| Learning Curve | ❌ Steep | ✅ Moderate |
| Cost | ~$290/month | ~$320/month |
| Node Management | ❌ Required | ✅ None |

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed comparison.

## Frequently Asked Questions

### Can I use RDS instead of containerized PostgreSQL?

Yes! For production, it's recommended to use Amazon RDS for PostgreSQL. Update the `DATABASE_URL` to point to your RDS instance and remove the PostgreSQL service from the stack.

### How do I add HTTPS?

Request an ACM certificate, add an HTTPS listener to the ALB, and attach the certificate. See [DEPLOYMENT.md](./DEPLOYMENT.md) for details.

### Can I deploy to multiple environments?

Yes! You can create separate stacks for dev/staging/prod by instantiating multiple stack instances with different configurations.

### How do I migrate data from Kubernetes?

1. Deploy the CDK stack
2. Use `pg_dump`/`pg_restore` for PostgreSQL
3. Export/import data for ClickHouse and RabbitMQ
4. Update DNS to point to new load balancers

### What about disaster recovery?

- Enable EFS backups
- Consider multi-region deployment
- Document restore procedures
- Test backups regularly

## Contributing

To contribute to this CDK code:

1. Fork the repository
2. Make changes in `lib/laminar-stack.ts`
3. Test with `npm run synth`
4. Deploy to a test AWS account
5. Submit a pull request with description

## Support

- **Issues**: Create an issue in the repository
- **AWS Support**: Contact AWS Support for service-specific issues
- **Community**: Join discussions in the project's community channels

## License

Same as the parent Laminar project.

## Acknowledgments

Built with:
- [AWS CDK](https://aws.amazon.com/cdk/) - Infrastructure as Code
- [Amazon ECS](https://aws.amazon.com/ecs/) - Container orchestration
- [AWS Fargate](https://aws.amazon.com/fargate/) - Serverless compute
- [Amazon EFS](https://aws.amazon.com/efs/) - Persistent storage

## Roadmap

Planned improvements:
- [ ] Multi-region support
- [ ] RDS integration option
- [ ] ElastiCache integration option
- [ ] Amazon MQ integration option
- [ ] Automated backup configuration
- [ ] Custom domain support in CDK
- [ ] WAF integration
- [ ] Auto-scaling policies
- [ ] Cost optimization recommendations
- [ ] Monitoring dashboards

---

**Ready to deploy?** Start with [QUICKSTART.md](./QUICKSTART.md)! 🚀

