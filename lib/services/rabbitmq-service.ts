import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as efs from 'aws-cdk-lib/aws-efs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';

export interface RabbitmqServiceProps {
  cluster: ecs.Cluster;
  namespace: servicediscovery.PrivateDnsNamespace;
  securityGroup: ec2.SecurityGroup;
  fileSystem: efs.FileSystem;
  accessPoint: efs.AccessPoint;
  appSecrets: secretsmanager.Secret;
}

export function createRabbitmqService(
  scope: Construct,
  props: RabbitmqServiceProps
): ecs.FargateService {
  const { cluster, namespace, securityGroup, fileSystem, accessPoint, appSecrets } = props;

  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'RabbitmqTaskDef', {
    memoryLimitMiB: 4096,
    cpu: 2048,
    volumes: [
      {
        name: 'rabbitmq-data',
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

  const container = taskDefinition.addContainer('rabbitmq', {
    image: ecs.ContainerImage.fromRegistry('rabbitmq:latest'),
    memoryLimitMiB: 4096,
    cpu: 2048,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'rabbitmq',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    environment: {
      RABBITMQ_SERVER_ADDITIONAL_ERL_ARGS: '-rabbit max_message_size 78643200',
    },
    secrets: {
      RABBITMQ_ERLANG_COOKIE: ecs.Secret.fromSecretsManager(appSecrets, 'RABBITMQ_ERLANG_COOKIE'),
      RABBITMQ_DEFAULT_USER: ecs.Secret.fromSecretsManager(appSecrets, 'RABBITMQ_DEFAULT_USER'),
      RABBITMQ_DEFAULT_PASS: ecs.Secret.fromSecretsManager(appSecrets, 'RABBITMQ_DEFAULT_PASS'),
    },
    portMappings: [
      {
        containerPort: 5672,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  container.addMountPoints({
    sourceVolume: 'rabbitmq-data',
    containerPath: '/var/lib/rabbitmq',
    readOnly: false,
  });

  const service = new ecs.FargateService(scope, 'RabbitmqService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'rabbitmq',
    securityGroups: [securityGroup],
    cloudMapOptions: {
      name: 'rabbitmq',
      cloudMapNamespace: namespace,
      dnsRecordType: servicediscovery.DnsRecordType.A,
    },
  });

  fileSystem.connections.allowDefaultPortFrom(service);
  
  // Grant EFS permissions to task execution role for IAM authentication
  fileSystem.grant(taskDefinition.taskRole, 'elasticfilesystem:ClientMount', 'elasticfilesystem:ClientWrite');

  return service;
}

