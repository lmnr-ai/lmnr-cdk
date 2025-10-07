# Laminar Architecture - Helm vs CDK

This document compares the Helm/Kubernetes deployment with the AWS CDK/Fargate deployment.

## Overview

Both deployments provide the same Laminar platform functionality but use different infrastructure primitives.

## Services Comparison

| Service | Helm/K8s | AWS CDK/Fargate |
|---------|----------|-----------------|
| Frontend | Kubernetes Deployment | ECS Fargate Service |
| App Server | Kubernetes Deployment + ConfigMap | ECS Fargate Service (multi-container) |
| PostgreSQL | StatefulSet + PVC | ECS Fargate Service + EFS |
| ClickHouse | StatefulSet + PVC | ECS Fargate Service + EFS |
| Redis | Deployment | ECS Fargate Service |
| RabbitMQ | StatefulSet + PVC | ECS Fargate Service + EFS |

## Infrastructure Components

### Networking

| Component | Helm/K8s | AWS CDK/Fargate |
|-----------|----------|-----------------|
| Network Isolation | Kubernetes NetworkPolicies | VPC + Security Groups |
| Internal DNS | CoreDNS | AWS Cloud Map |
| Service Discovery | Kubernetes Service | AWS Cloud Map Private DNS |
| Ingress | AWS ALB Ingress Controller | Application Load Balancer |
| Load Balancer | Service type: LoadBalancer | Network Load Balancer |

### Storage

| Component | Helm/K8s | AWS CDK/Fargate |
|-----------|----------|-----------------|
| Storage Class | EBS gp3 volumes | N/A |
| Persistent Volumes | PersistentVolumeClaim | EFS Access Points |
| Volume Management | Kubernetes PV/PVC | EFS File Systems |
| Backup | EBS Snapshots | EFS Backups |

### Secrets Management

| Component | Helm/K8s | AWS CDK/Fargate |
|-----------|----------|-----------------|
| Secret Storage | Kubernetes Secrets | AWS Secrets Manager |
| Secret Injection | envFrom/secretRef | ECS Secrets |
| Rotation | Manual | AWS Secrets Manager Rotation |

### Compute

| Component | Helm/K8s | AWS CDK/Fargate |
|-----------|----------|-----------------|
| Orchestrator | Kubernetes | Amazon ECS |
| Node Management | EKS Node Groups | Serverless (Fargate) |
| Scaling | Horizontal Pod Autoscaler | ECS Service Auto Scaling |
| Resource Limits | requests/limits | Task CPU/Memory |

## Architecture Diagrams

### Helm/Kubernetes Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Internet                             │
└──────────────────────┬──────────────────────────────────────┘
                       │
            ┌──────────┴──────────┐
            │  AWS ALB Ingress    │
            │  Controller         │
            └──────────┬──────────┘
                       │
    ┌──────────────────┴──────────────────┐
    │                                     │
    │         EKS Cluster (VPC)           │
    │                                     │
    │  ┌─────────────┐  ┌──────────────┐  │
    │  │  Frontend   │  │  App Server  │  │
    │  │  (Pods)     │  │  (Pods)      │  │
    │  └──────┬──────┘  └──────┬───────┘  │
    │         │                │          │
    │  ┌──────┴────────────────┴───────┐  │
    │  │      CoreDNS / Services       │  │
    │  └──────┬────────────────┬───────┘  │
    │         │                │          │
    │  ┌──────┴──────┐  ┌──────┴──────┐   │
    │  │  PostgreSQL │  │ ClickHouse  │   │
    │  │  (StatefulS)│  │ (StatefulS) │   │
    │  └──────┬──────┘  └──────┬──────┘   │
    │         │                │          │
    │  ┌──────┴──────┐  ┌──────┴──────┐   │
    │  │  Redis      │  │  RabbitMQ   │   │
    │  │  (Pod)      │  │  (StatefulS)│   │
    │  └─────────────┘  └─────────────┘   │
    │         │                │          │
    │  ┌──────┴────────────────┴───────┐  │
    │  │      EBS Volumes (gp3)        │  │
    │  └───────────────────────────────┘  │
    │                                     │
    └─────────────────────────────────────┘
```

### AWS CDK/Fargate Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Internet                             │
└──────────────┬──────────────────────┬───────────────────────┘
               │                      │
       ┌───────┴────────┐    ┌────────┴────────┐
       │  Frontend ALB  │    │ App Server NLB  │
       └───────┬────────┘    └────────┬────────┘
               │                      │
    ┌──────────┴──────────────────────┴──────────────────┐
    │                  VPC                               │
    │                                                    │
    │  Public Subnets              Private Subnets       │
    │  ┌─────────────┐             ┌─────────────────┐   │
    │  │ NAT Gateway │────────────▶│  ECS Cluster    │   │
    │  └─────────────┘             │  (Fargate)      │   │
    │                              │                 │   │
    │                              │ ┌─────────────┐ │   │
    │                              │ │  Frontend   │ │   │
    │                              │ │  (Task)     │ │   │
    │                              │ └──────┬──────┘ │   │
    │                              │        │        │   │
    │                              │ ┌──────┴──────┐ │   │
    │                              │ │ App Server  │ │   │
    │                              │ │ (Task)      │ │   │
    │                              │ └──────┬──────┘ │   │
    │                              │        │        │   │
    │  ┌────────────────┐          │ ┌──────┴──────┐ │   │
    │  │ AWS Cloud Map  │◀─────────┼─┤  Services   │ │   │
    │  │ (Service Disc) │          │ │  Discovery  │ │   │
    │  └────────────────┘          │ └──────┬──────┘ │   │
    │                               │        │       │   │
    │                               │ ┌──────┴──────┐│   │
    │                               │ │ PostgreSQL  ││   │
    │                               │ │ (Task+EFS)  ││   │
    │                               │ └─────────────┘│   │
    │                               │ ┌─────────────┐│   │
    │                               │ │ ClickHouse  ││   │
    │                               │ │ (Task+EFS)  ││   │
    │                               │ └─────────────┘│   │
    │                               │ ┌─────────────┐│   │
    │                               │ │   Redis     ││   │
    │                               │ │   (Task)    ││   │
    │                               │ └─────────────┘│   │
    │                               │ ┌─────────────┐│   │
    │                               │ │  RabbitMQ   ││   │
    │                               │ │ (Task+EFS)  ││   │
    │                               │ └─────────────┘│   │
    │                               └────────────────┘   │
    │                                                    │
    │  ┌──────────────────────────────────────────────┐  │
    │  │     EFS File Systems (Encrypted)             │  │
    │  │  - PostgreSQL Data                           │  │
    │  │  - ClickHouse Data                           │  │
    │  │  - RabbitMQ Data                             │  │
    │  └──────────────────────────────────────────────┘  │
    │                                                    │
    └────────────────────────────────────────────────────┘
              │
    ┌─────────┴──────────┐
    │ AWS Secrets Manager│
    │  (App Secrets)     │
    └────────────────────┘
```

## Feature Comparison

### ✅ Advantages of CDK/Fargate

1. **Serverless Compute**: No node management, automatic patching
2. **Native AWS Integration**: Direct integration with AWS services
3. **Simplified Operations**: No Kubernetes control plane to manage
4. **Fine-grained IAM**: Per-task IAM roles with least privilege
5. **Cost Efficiency**: Pay only for container runtime
6. **Auto-scaling**: Built-in integration with Application Auto Scaling
7. **Security**: AWS Secrets Manager with automatic rotation
8. **Monitoring**: Native CloudWatch integration

### ✅ Advantages of Helm/Kubernetes

1. **Portability**: Can run on any Kubernetes cluster (multi-cloud)
2. **Rich Ecosystem**: Large community, many tools and operators
3. **Advanced Networking**: NetworkPolicies, service mesh options
4. **Declarative**: GitOps-friendly with tools like ArgoCD
5. **Mature Storage**: Advanced volume management with CSI drivers
6. **Development Tools**: kubectl, k9s, lens, etc.
7. **Local Testing**: minikube, kind, k3s for local development
8. **Vendor Neutral**: Not locked into AWS

### ⚖️ Trade-offs

| Aspect | Helm/K8s | CDK/Fargate |
|--------|----------|-------------|
| Learning Curve | Steep (Kubernetes concepts) | Moderate (AWS services) |
| Operational Overhead | High (cluster management) | Low (managed service) |
| Flexibility | Very High | Moderate |
| Cost | Predictable (node-based) | Variable (container-based) |
| Lock-in | Low | High (AWS-specific) |
| Startup Time | Fast (seconds) | Slower (30-60s for cold start) |
| Scaling Speed | Fast | Moderate |
| Multi-tenancy | Excellent | Good |

## Migration Path

### From Helm to CDK

1. Export configurations from Kubernetes
2. Deploy CDK stack to AWS
3. Migrate data:
   - PostgreSQL: pg_dump/restore
   - ClickHouse: Export/import
   - RabbitMQ: Federation or export/import
4. Update DNS to point to new load balancers
5. Decommission Kubernetes cluster

### From CDK to Helm

1. Deploy Helm chart to Kubernetes cluster
2. Migrate data from EFS to PVCs
3. Export secrets from Secrets Manager to K8s secrets
4. Update DNS to point to new ingress
5. Decommission AWS resources

## Resource Mapping

### Service Discovery

**Helm/K8s:**
```yaml
# Access PostgreSQL
postgresql://postgres-service:5432
```

**CDK/Fargate:**
```typescript
// Access PostgreSQL
postgresql://postgres.laminar.local:5432
```

### Environment Variables

**Helm/K8s:**
```yaml
env:
  - name: DATABASE_URL
    valueFrom:
      secretKeyRef:
        name: app-secrets
        key: DATABASE_URL
```

**CDK/Fargate:**
```typescript
secrets: {
  DATABASE_URL: ecs.Secret.fromSecretsManager(appSecrets, 'DATABASE_URL')
}
```

### Persistent Storage

**Helm/K8s:**
```yaml
volumeClaimTemplates:
  - metadata:
      name: postgres-data
    spec:
      accessModes: [ "ReadWriteOnce" ]
      storageClassName: "ebs-sc"
      resources:
        requests:
          storage: 20Gi
```

**CDK/Fargate:**
```typescript
const postgresFileSystem = new efs.FileSystem(this, 'PostgresFileSystem', {
  vpc,
  encrypted: true,
  removalPolicy: cdk.RemovalPolicy.RETAIN,
});
```

## Security Comparison

| Security Feature | Helm/K8s | CDK/Fargate |
|------------------|----------|-------------|
| Network Isolation | NetworkPolicies | Security Groups |
| Secret Encryption | etcd encryption at rest | Secrets Manager (KMS) |
| RBAC | Kubernetes RBAC | IAM Policies |
| Pod Security | PodSecurityPolicy/Standards | Task IAM Roles |
| Runtime Security | AppArmor/Seccomp | Fargate Security |
| Audit Logging | Kubernetes Audit Logs | CloudTrail |
| Vulnerability Scanning | External tools | ECR Image Scanning |

## Performance Comparison

### Cold Start

- **Helm/K8s**: ~5-10 seconds (pod startup)
- **CDK/Fargate**: ~30-60 seconds (Fargate provisioning)

### Scaling

- **Helm/K8s**: Seconds (if nodes available), minutes (if node scaling needed)
- **CDK/Fargate**: 1-2 minutes (new tasks)

### Resource Efficiency

- **Helm/K8s**: Higher bin-packing efficiency
- **CDK/Fargate**: Fixed task sizes, some waste

### Network Performance

- **Helm/K8s**: Slightly faster (direct pod-to-pod)
- **CDK/Fargate**: Very similar (ENI per task)

## Cost Analysis

### Monthly Cost Example (Same Workload)

**Helm/K8s (EKS):**
- Control Plane: $72/month
- 3 x t3a.xlarge nodes: ~$150/month
- EBS volumes: ~$20/month
- Load Balancers: ~$50/month
- **Total: ~$292/month**

**CDK/Fargate:**
- Fargate compute: ~$250-300/month
- EFS storage: ~$10-20/month
- Load Balancers: ~$50/month
- **Total: ~$320-370/month**

**Note**: Costs are similar, but Fargate eliminates node management overhead.

## Recommendations

### Use Helm/Kubernetes if:
- You need multi-cloud portability
- You have existing Kubernetes expertise
- You need advanced networking features
- You want vendor independence
- You need very fast cold starts

### Use CDK/Fargate if:
- You're AWS-native
- You want minimal operational overhead
- You prefer AWS-native services
- You need fine-grained IAM integration
- You want serverless compute

## Hybrid Approach

You can also use both:
- **Development**: CDK/Fargate (easy setup)
- **Production**: Helm/K8s (full control)

Or vice versa:
- **Development**: Minikube/Kind (local testing)
- **Production**: CDK/Fargate (managed service)

## Conclusion

Both architectures provide robust, scalable deployments of the Laminar platform. The choice depends on your team's expertise, operational preferences, and strategic direction regarding cloud services.

The CDK/Fargate approach is particularly well-suited for teams that:
- Are already invested in AWS
- Want to minimize operational overhead
- Prefer managed services over self-managed infrastructure
- Have smaller teams without dedicated platform engineers

The Helm/Kubernetes approach excels for teams that:
- Need multi-cloud or on-premises deployment options
- Have Kubernetes expertise
- Require maximum flexibility and control
- Are building a platform engineering practice

Both are production-ready and can be maintained long-term.
