import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';

export interface AppServerServiceProps {
  vpc: ec2.Vpc;
  cluster: ecs.Cluster;
  namespace: servicediscovery.PrivateDnsNamespace;
  securityGroup: ec2.SecurityGroup;
  appSecrets: secretsmanager.Secret;
  environment: string;
  imageTag: string;
}

export interface AppServerServiceResult {
  service: ecs.FargateService;
  nlb: elbv2.NetworkLoadBalancer;
}

export function createAppServerService(
  scope: Construct,
  props: AppServerServiceProps
): AppServerServiceResult {
  const { vpc, cluster, namespace, securityGroup, appSecrets, environment, imageTag } = props;

  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'AppServerTaskDef', {
    memoryLimitMiB: 8192,
    cpu: 2048,
  });

  // Main app server container
  taskDefinition.addContainer('app-server', {
    image: ecs.ContainerImage.fromRegistry(`ghcr.io/lmnr-ai/app-server:${imageTag}`),
    memoryLimitMiB: 7936,
    cpu: 1948,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'app-server',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    environment: {
      PORT: '8000',
      GRPC_PORT: '8001',
      DATABASE_MAX_CONNECTIONS: '96',
      NUM_WORKERS_PER_THREAD: '8',
      NUM_BROWSER_EVENTS_WORKERS_PER_THREAD: '8',
      BROWSER_EVENTS_MAX_BATCH_SIZE: '64',
      HTTP_PAYLOAD_LIMIT: '26214400',
      GRPC_PAYLOAD_LIMIT: '26214400',
      REDIS_URL: 'redis://redis.laminar.local:6379',
      ENVIRONMENT: environment,
    },
    secrets: {
      RABBITMQ_URL: ecs.Secret.fromSecretsManager(appSecrets, 'RABBITMQ_URL'),
      DATABASE_URL: ecs.Secret.fromSecretsManager(appSecrets, 'DATABASE_URL'),
      CLICKHOUSE_URL: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_URL'),
      CLICKHOUSE_USER: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_USER'),
      CLICKHOUSE_PASSWORD: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_PASSWORD'),
      AEAD_SECRET_KEY: ecs.Secret.fromSecretsManager(appSecrets, 'AEAD_SECRET_KEY'),
      AWS_ACCESS_KEY_ID: ecs.Secret.fromSecretsManager(appSecrets, 'AWS_ACCESS_KEY_ID'),
      AWS_SECRET_ACCESS_KEY: ecs.Secret.fromSecretsManager(appSecrets, 'AWS_SECRET_ACCESS_KEY'),
      S3_TRACE_PAYLOADS_BUCKET: ecs.Secret.fromSecretsManager(appSecrets, 'S3_TRACE_PAYLOADS_BUCKET'),
    },
    portMappings: [
      {
        containerPort: 8000,
        protocol: ecs.Protocol.TCP,
      },
      {
        containerPort: 8001,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  // Nginx sidecar container
  taskDefinition.addContainer('nginx', {
    image: ecs.ContainerImage.fromRegistry('nginx:alpine'),
    memoryLimitMiB: 256,
    cpu: 100,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'nginx',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    command: [
      '/bin/sh',
      '-c',
      `echo 'server {
  listen 8080;
  client_max_body_size 25M;
  
  location ~* ^/v1/ {
    proxy_pass http://localhost:8000;
    proxy_set_header Host \\$host;
    proxy_set_header X-Real-IP \\$remote_addr;
    proxy_buffering off;
    proxy_http_version 1.1;
    chunked_transfer_encoding on;
  }
  
  location /health {
    proxy_pass http://localhost:8000;
    proxy_set_header Host \\$host;
    proxy_set_header X-Real-IP \\$remote_addr;
  }
  
  location / {
    return 404;
  }
}' > /etc/nginx/conf.d/default.conf && nginx -g 'daemon off;'`,
    ],
    portMappings: [
      {
        containerPort: 8080,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  appSecrets.grantRead(taskDefinition.taskRole);

  const service = new ecs.FargateService(scope, 'AppServerService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'app-server',
    securityGroups: [securityGroup],
    cloudMapOptions: {
      name: 'app-server',
      cloudMapNamespace: namespace,
      dnsRecordType: servicediscovery.DnsRecordType.A,
    },
    healthCheckGracePeriod: cdk.Duration.seconds(180), // Give time for dependencies to initialize
  });

  // Network Load Balancer for App Server
  const nlb = new elbv2.NetworkLoadBalancer(scope, 'AppServerNLB', {
    vpc,
    internetFacing: true,
    loadBalancerName: 'laminar-app-server-nlb',
  });

  const listener = nlb.addListener('AppServerListener', {
    port: 80,
    protocol: elbv2.Protocol.TCP,
  });

  listener.addTargets('AppServerTargets', {
    port: 8080,
    protocol: elbv2.Protocol.TCP,
    targets: [service],
    healthCheck: {
      enabled: true,
      protocol: elbv2.Protocol.HTTP,
      path: '/health',
      interval: cdk.Duration.seconds(30),
      timeout: cdk.Duration.seconds(10),
      healthyThresholdCount: 2,
      unhealthyThresholdCount: 3,
    },
  });

  securityGroup.addIngressRule(
    ec2.Peer.anyIpv4(),
    ec2.Port.tcp(8080),
    'Allow HTTP traffic from NLB'
  );

  return { service, nlb };
}

