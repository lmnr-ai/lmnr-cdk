import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

export interface FrontendServiceProps {
  vpc: ec2.Vpc;
  cluster: ecs.Cluster;
  securityGroup: ec2.SecurityGroup;
  appSecrets: secretsmanager.Secret;
  environment: string;
  imageTag: string;
}

export interface FrontendServiceResult {
  service: ecs.FargateService;
  alb: elbv2.ApplicationLoadBalancer;
}

export function createFrontendService(
  scope: Construct,
  props: FrontendServiceProps
): FrontendServiceResult {
  const { vpc, cluster, securityGroup, appSecrets, environment, imageTag } = props;

  // Create the Application Load Balancer first
  const alb = new elbv2.ApplicationLoadBalancer(scope, 'FrontendALB', {
    vpc,
    internetFacing: true,
    loadBalancerName: 'laminar-frontend-alb',
  });

  // Create SSM Parameter with the ALB DNS name for NEXTAUTH_URL
  const nextAuthUrlParameter = new ssm.StringParameter(scope, 'NextAuthUrlParameter', {
    parameterName: '/laminar/frontend/nextauth-url',
    stringValue: `http://${alb.loadBalancerDnsName}`,
    description: 'NextAuth URL for frontend service (ALB DNS name)',
  });

  // Create task definition with environment variables
  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'FrontendTaskDef', {
    memoryLimitMiB: 4096,
    cpu: 2048,
  });

  taskDefinition.addContainer('frontend', {
    image: ecs.ContainerImage.fromRegistry(`ghcr.io/lmnr-ai/frontend:${imageTag}`),
    memoryLimitMiB: 4096,
    cpu: 2048,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'frontend',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    environment: {
      BACKEND_URL: 'http://app-server.laminar.local:8000',
      REDIS_URL: 'redis://redis.laminar.local:6379',
      ENVIRONMENT: environment,
    },
    secrets: {
      NEXTAUTH_URL: ecs.Secret.fromSsmParameter(nextAuthUrlParameter),
      DATABASE_URL: ecs.Secret.fromSecretsManager(appSecrets, 'DATABASE_URL'),
      NEXTAUTH_SECRET: ecs.Secret.fromSecretsManager(appSecrets, 'NEXTAUTH_SECRET'),
      CLICKHOUSE_URL: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_URL'),
      CLICKHOUSE_USER: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_USER'),
      CLICKHOUSE_PASSWORD: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_PASSWORD'),
      AEAD_SECRET_KEY: ecs.Secret.fromSecretsManager(appSecrets, 'AEAD_SECRET_KEY'),
      SHARED_SECRET_TOKEN: ecs.Secret.fromSecretsManager(appSecrets, 'SHARED_SECRET_TOKEN'),
      AWS_ACCESS_KEY_ID: ecs.Secret.fromSecretsManager(appSecrets, 'AWS_ACCESS_KEY_ID'),
      AWS_SECRET_ACCESS_KEY: ecs.Secret.fromSecretsManager(appSecrets, 'AWS_SECRET_ACCESS_KEY'),
      S3_TRACE_PAYLOADS_BUCKET: ecs.Secret.fromSecretsManager(appSecrets, 'S3_TRACE_PAYLOADS_BUCKET'),
    },
    portMappings: [
      {
        containerPort: 3000,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  // Grant permissions to read from SSM and Secrets Manager
  nextAuthUrlParameter.grantRead(taskDefinition.taskRole);
  appSecrets.grantRead(taskDefinition.taskRole);

  const service = new ecs.FargateService(scope, 'FrontendService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'frontend',
    securityGroups: [securityGroup],
    healthCheckGracePeriod: cdk.Duration.seconds(180), // Give time for dependencies to initialize
  });

  const listener = alb.addListener('FrontendListener', {
    port: 80,
    protocol: elbv2.ApplicationProtocol.HTTP,
  });

  listener.addTargets('FrontendTargets', {
    port: 3000,
    protocol: elbv2.ApplicationProtocol.HTTP,
    targets: [service],
    healthCheck: {
      path: '/',
      interval: cdk.Duration.seconds(30),
      timeout: cdk.Duration.seconds(10),
      healthyThresholdCount: 2,
      unhealthyThresholdCount: 3,
    },
  });

  securityGroup.addIngressRule(
    ec2.Peer.securityGroupId(alb.connections.securityGroups[0].securityGroupId),
    ec2.Port.tcp(3000),
    'Allow HTTP traffic from ALB'
  );

  return { service, alb };
}

