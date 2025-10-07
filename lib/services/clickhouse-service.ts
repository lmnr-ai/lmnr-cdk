import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as efs from 'aws-cdk-lib/aws-efs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';

export interface ClickhouseServiceProps {
  cluster: ecs.Cluster;
  namespace: servicediscovery.PrivateDnsNamespace;
  securityGroup: ec2.SecurityGroup;
  fileSystem: efs.FileSystem;
  accessPoint: efs.AccessPoint;
  appSecrets: secretsmanager.Secret;
}

export function createClickhouseService(
  scope: Construct,
  props: ClickhouseServiceProps
): ecs.FargateService {
  const { cluster, namespace, securityGroup, fileSystem, accessPoint, appSecrets } = props;

  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'ClickhouseTaskDef', {
    memoryLimitMiB: 4096,
    cpu: 2048,
    volumes: [
      {
        name: 'clickhouse-data',
        efsVolumeConfiguration: {
          fileSystemId: fileSystem.fileSystemId,
          transitEncryption: 'ENABLED',
          authorizationConfig: {
            accessPointId: accessPoint.accessPointId,
            iam: 'ENABLED',
          },
        },
      },
    ],
  });

  const container = taskDefinition.addContainer('clickhouse', {
    image: ecs.ContainerImage.fromRegistry('clickhouse/clickhouse-server:latest'),
    memoryLimitMiB: 4096,
    cpu: 2048,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'clickhouse',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    secrets: {
      CLICKHOUSE_USER: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_USER'),
      CLICKHOUSE_PASSWORD: ecs.Secret.fromSecretsManager(appSecrets, 'CLICKHOUSE_PASSWORD'),
      CLICKHOUSE_DB: ecs.Secret.fromSecretsManager(appSecrets, 'POSTGRES_DB'),
    },
    portMappings: [
      {
        containerPort: 8123,
        protocol: ecs.Protocol.TCP,
      },
      {
        containerPort: 9000,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  container.addMountPoints({
    sourceVolume: 'clickhouse-data',
    containerPath: '/var/lib/clickhouse',
    readOnly: false,
  });

  const service = new ecs.FargateService(scope, 'ClickhouseService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'clickhouse',
    securityGroups: [securityGroup],
    cloudMapOptions: {
      name: 'clickhouse',
      cloudMapNamespace: namespace,
      dnsRecordType: servicediscovery.DnsRecordType.A,
    },
  });

  fileSystem.connections.allowDefaultPortFrom(service);
  
  // Grant EFS permissions to task execution role for IAM authentication
  fileSystem.grant(taskDefinition.taskRole, 'elasticfilesystem:ClientMount', 'elasticfilesystem:ClientWrite');

  return service;
}

