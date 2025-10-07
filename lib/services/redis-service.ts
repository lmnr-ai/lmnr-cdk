import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';

export interface RedisServiceProps {
  cluster: ecs.Cluster;
  namespace: servicediscovery.PrivateDnsNamespace;
  securityGroup: ec2.SecurityGroup;
}

export function createRedisService(
  scope: Construct,
  props: RedisServiceProps
): ecs.FargateService {
  const { cluster, namespace, securityGroup } = props;

  const taskDefinition = new ecs.FargateTaskDefinition(scope, 'RedisTaskDef', {
    memoryLimitMiB: 1024,
    cpu: 256,
  });

  taskDefinition.addContainer('redis', {
    image: ecs.ContainerImage.fromRegistry('valkey/valkey:latest'),
    memoryLimitMiB: 1024,
    cpu: 256,
    logging: ecs.LogDrivers.awsLogs({
      streamPrefix: 'redis',
      logRetention: logs.RetentionDays.ONE_WEEK,
    }),
    portMappings: [
      {
        containerPort: 6379,
        protocol: ecs.Protocol.TCP,
      },
    ],
  });

  const service = new ecs.FargateService(scope, 'RedisService', {
    cluster,
    taskDefinition,
    desiredCount: 1,
    serviceName: 'redis',
    securityGroups: [securityGroup],
    cloudMapOptions: {
      name: 'redis',
      cloudMapNamespace: namespace,
      dnsRecordType: servicediscovery.DnsRecordType.A,
    },
  });

  return service;
}

