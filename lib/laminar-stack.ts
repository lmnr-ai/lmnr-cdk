import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as efs from 'aws-cdk-lib/aws-efs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';
import { createRedisService } from './services/redis-service';
import { createPostgresService } from './services/postgres-service';
import { createClickhouseService } from './services/clickhouse-service';
import { createRabbitmqService } from './services/rabbitmq-service';
import { createAppServerService } from './services/app-server-service';
import { createFrontendService } from './services/frontend-service';

export interface LaminarStackProps extends cdk.StackProps {
  // Optional configuration overrides
  environment?: string;
  imageTag?: string;
}

export class LaminarStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: LaminarStackProps) {
    super(scope, id, props);

    const environment = props?.environment || 'FULL';
    const imageTag = props?.imageTag || 'latest';

    // VPC with public and private subnets
    const vpc = new ec2.Vpc(this, 'LaminarVpc', {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        {
          cidrMask: 24,
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
        },
        {
          cidrMask: 24,
          name: 'Private',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
        },
      ],
    });

    // ECS Cluster
    const cluster = new ecs.Cluster(this, 'LaminarCluster', {
      vpc,
      clusterName: 'laminar-cluster',
      containerInsights: true,
    });

    // Cloud Map namespace for service discovery
    const namespace = new servicediscovery.PrivateDnsNamespace(this, 'LaminarNamespace', {
      name: 'laminar.local',
      vpc,
      description: 'Private DNS namespace for Laminar services',
    });

    // Secrets Manager for sensitive data
    const appSecrets = new secretsmanager.Secret(this, 'LaminarSecrets', {
      secretName: 'laminar/app-secrets',
      description: 'Secrets for Laminar application',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          NEXTAUTH_SECRET: 'abc',
          RABBITMQ_ERLANG_COOKIE: 'rabbitmq-erlang-cookie',
          RABBITMQ_DEFAULT_USER: 'admin',
          RABBITMQ_DEFAULT_PASS: 'rabbitmq123',
          RABBITMQ_URL: 'amqp://admin:rabbitmq123@rabbitmq.laminar.local:5672',
          CLICKHOUSE_USER: 'default',
          CLICKHOUSE_PASSWORD: 'clickhouse123',
          CLICKHOUSE_URL: 'http://clickhouse.laminar.local:8123',
          POSTGRES_USER: 'lmnr',
          POSTGRES_PASSWORD: 'lmnr123',
          POSTGRES_DB: 'lmnr',
          DATABASE_URL: 'postgresql://lmnr:lmnr123@postgres.laminar.local:5432/lmnr',
          AEAD_SECRET_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
          SHARED_SECRET_TOKEN: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
          AWS_ACCESS_KEY_ID: '<AWS_ACCESS_KEY_ID>',
          AWS_SECRET_ACCESS_KEY: '<AWS_SECRET_ACCESS_KEY>',
          S3_TRACE_PAYLOADS_BUCKET: '<s3-bucket-name>',
        }),
        generateStringKey: 'GENERATED_KEY',
      },
    });

    // EFS for persistent storage
    const postgresFileSystem = new efs.FileSystem(this, 'PostgresFileSystem', {
      vpc,
      encrypted: true,
      performanceMode: efs.PerformanceMode.GENERAL_PURPOSE,
      throughputMode: efs.ThroughputMode.BURSTING,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      fileSystemName: 'laminar-postgres-efs',
    });

    const clickhouseFileSystem = new efs.FileSystem(this, 'ClickhouseFileSystem', {
      vpc,
      encrypted: true,
      performanceMode: efs.PerformanceMode.GENERAL_PURPOSE,
      throughputMode: efs.ThroughputMode.BURSTING,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      fileSystemName: 'laminar-clickhouse-efs',
    });

    const rabbitmqFileSystem = new efs.FileSystem(this, 'RabbitmqFileSystem', {
      vpc,
      encrypted: true,
      performanceMode: efs.PerformanceMode.GENERAL_PURPOSE,
      throughputMode: efs.ThroughputMode.BURSTING,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      fileSystemName: 'laminar-rabbitmq-efs',
    });

    // Access points for EFS
    const postgresAccessPoint = postgresFileSystem.addAccessPoint('PostgresAccessPoint', {
      path: '/data',
      createAcl: {
        ownerGid: '999',
        ownerUid: '999',
        permissions: '755',
      },
      posixUser: {
        gid: '999',
        uid: '999',
      },
    });

    const clickhouseAccessPoint = clickhouseFileSystem.addAccessPoint('ClickhouseAccessPoint', {
      path: '/data',
      createAcl: {
        ownerGid: '101',
        ownerUid: '101',
        permissions: '755',
      },
      posixUser: {
        gid: '101',
        uid: '101',
      },
    });

    const rabbitmqAccessPoint = rabbitmqFileSystem.addAccessPoint('RabbitmqAccessPoint', {
      path: '/data',
      createAcl: {
        ownerGid: '999',
        ownerUid: '999',
        permissions: '755',
      },
      posixUser: {
        gid: '999',
        uid: '999',
      },
    });

    // Security Groups
    const redisSecurityGroup = new ec2.SecurityGroup(this, 'RedisSecurityGroup', {
      vpc,
      description: 'Security group for Redis',
      allowAllOutbound: true,
    });

    const postgresSecurityGroup = new ec2.SecurityGroup(this, 'PostgresSecurityGroup', {
      vpc,
      description: 'Security group for PostgreSQL',
      allowAllOutbound: true,
    });

    const clickhouseSecurityGroup = new ec2.SecurityGroup(this, 'ClickhouseSecurityGroup', {
      vpc,
      description: 'Security group for ClickHouse',
      allowAllOutbound: true,
    });

    const rabbitmqSecurityGroup = new ec2.SecurityGroup(this, 'RabbitmqSecurityGroup', {
      vpc,
      description: 'Security group for RabbitMQ',
      allowAllOutbound: true,
    });

    const appServerSecurityGroup = new ec2.SecurityGroup(this, 'AppServerSecurityGroup', {
      vpc,
      description: 'Security group for App Server',
      allowAllOutbound: true,
    });

    const frontendSecurityGroup = new ec2.SecurityGroup(this, 'FrontendSecurityGroup', {
      vpc,
      description: 'Security group for Frontend',
      allowAllOutbound: true,
    });

    // Security group rules
    redisSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(appServerSecurityGroup.securityGroupId),
      ec2.Port.tcp(6379),
      'Allow Redis access from App Server'
    );
    redisSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(frontendSecurityGroup.securityGroupId),
      ec2.Port.tcp(6379),
      'Allow Redis access from Frontend'
    );

    postgresSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(appServerSecurityGroup.securityGroupId),
      ec2.Port.tcp(5432),
      'Allow Postgres access from App Server'
    );
    postgresSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(frontendSecurityGroup.securityGroupId),
      ec2.Port.tcp(5432),
      'Allow Postgres access from Frontend'
    );

    clickhouseSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(appServerSecurityGroup.securityGroupId),
      ec2.Port.tcp(8123),
      'Allow ClickHouse HTTP access from App Server'
    );
    clickhouseSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(appServerSecurityGroup.securityGroupId),
      ec2.Port.tcp(9000),
      'Allow ClickHouse native access from App Server'
    );
    clickhouseSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(frontendSecurityGroup.securityGroupId),
      ec2.Port.tcp(8123),
      'Allow ClickHouse HTTP access from Frontend'
    );

    rabbitmqSecurityGroup.addIngressRule(
      ec2.Peer.securityGroupId(appServerSecurityGroup.securityGroupId),
      ec2.Port.tcp(5672),
      'Allow RabbitMQ access from App Server'
    );

    // Redis Service
    createRedisService(this, {
      cluster,
      namespace,
      securityGroup: redisSecurityGroup,
    });

    // PostgreSQL Service
    createPostgresService(this, {
      cluster,
      namespace,
      securityGroup: postgresSecurityGroup,
      fileSystem: postgresFileSystem,
      accessPoint: postgresAccessPoint,
      appSecrets,
    });

    // ClickHouse Service
    createClickhouseService(this, {
      cluster,
      namespace,
      securityGroup: clickhouseSecurityGroup,
      fileSystem: clickhouseFileSystem,
      accessPoint: clickhouseAccessPoint,
      appSecrets,
    });

    // RabbitMQ Service
    createRabbitmqService(this, {
      cluster,
      namespace,
      securityGroup: rabbitmqSecurityGroup,
      fileSystem: rabbitmqFileSystem,
      accessPoint: rabbitmqAccessPoint,
      appSecrets,
    });

    // App Server Service with nginx sidecar
    const { nlb: appServerNLB } = createAppServerService(this, {
      vpc,
      cluster,
      namespace,
      securityGroup: appServerSecurityGroup,
      appSecrets,
      environment,
      imageTag,
    });

    // Frontend Service
    const { alb: frontendALB } = createFrontendService(this, {
      vpc,
      cluster,
      securityGroup: frontendSecurityGroup,
      appSecrets,
      environment,
      imageTag,
    });

    // Outputs
    new cdk.CfnOutput(this, 'FrontendURL', {
      value: `http://${frontendALB.loadBalancerDnsName}`,
      description: 'Frontend Application Load Balancer URL',
    });

    new cdk.CfnOutput(this, 'AppServerURL', {
      value: `http://${appServerNLB.loadBalancerDnsName}`,
      description: 'App Server Network Load Balancer URL',
    });

    new cdk.CfnOutput(this, 'SecretsManagerArn', {
      value: appSecrets.secretArn,
      description: 'ARN of the Secrets Manager secret containing application secrets',
    });

    new cdk.CfnOutput(this, 'ClusterName', {
      value: cluster.clusterName,
      description: 'ECS Cluster Name',
    });

    new cdk.CfnOutput(this, 'VpcId', {
      value: vpc.vpcId,
      description: 'VPC ID',
    });
  }
}
