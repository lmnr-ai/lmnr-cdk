import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as efs from 'aws-cdk-lib/aws-efs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';

export interface PostgresServiceProps {
  cluster: ecs.Cluster;
  namespace: servicediscovery.PrivateDnsNamespace;
  securityGroup: ec2.SecurityGroup;
  fileSystem: efs.FileSystem;
  accessPoint: efs.AccessPoint;
  appSecrets: secretsmanager.Secret;
}

export function createPostgresService(
  scope: Construct,
  props: PostgresServiceProps
): ecs.FargateService {
  const { cluster, namespace, securityGroup, fileSystem, accessPoint, appSecrets } = props;

  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'PostgresTaskDef', {
    memoryLimitMiB: 4096,
    cpu: 2048,
    volumes: [
      {
        name: 'postgres-data',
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

  const container = taskDefinition.addContainer('postgres', {
    image: ecs.ContainerImage.fromRegistry('postgres:15'),
    memoryLimitMiB: 4096,
    cpu: 2048,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'postgres',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    environment: {
      PGDATA: '/var/lib/postgresql/data/pgdata',
    },
    secrets: {
      POSTGRES_USER: ecs.Secret.fromSecretsManager(appSecrets, 'POSTGRES_USER'),
      POSTGRES_PASSWORD: ecs.Secret.fromSecretsManager(appSecrets, 'POSTGRES_PASSWORD'),
      POSTGRES_DB: ecs.Secret.fromSecretsManager(appSecrets, 'POSTGRES_DB'),
    },
    portMappings: [
      {
        containerPort: 5432,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  container.addMountPoints({
    sourceVolume: 'postgres-data',
    containerPath: '/var/lib/postgresql/data',
    readOnly: false,
  });

  const service = new ecs.FargateService(scope, 'PostgresService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'postgres',
    securityGroups: [securityGroup],
    cloudMapOptions: {
      name: 'postgres',
      cloudMapNamespace: namespace,
      dnsRecordType: servicediscovery.DnsRecordType.A,
    },
  });

  fileSystem.connections.allowDefaultPortFrom(service);
  
  // Grant EFS permissions to task execution role for IAM authentication
  fileSystem.grant(taskDefinition.taskRole, 'elasticfilesystem:ClientMount', 'elasticfilesystem:ClientWrite');

  return service;
}

