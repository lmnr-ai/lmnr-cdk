// Configuration example for Laminar CDK deployment
// Copy this file to config.ts and update with your values

export interface LaminarConfig {
  // AWS Configuration
  account?: string;
  region: string;

  // Application Configuration
  environment: 'FULL' | 'DEMO' | 'DEV';
  imageTag: string;

  // Domain Configuration (optional)
  domainName?: string;
  certificateArn?: string;

  // Resource Sizing
  frontend: {
    cpu: number;
    memory: number;
    desiredCount: number;
  };
  appServer: {
    cpu: number;
    memory: number;
    desiredCount: number;
  };
  postgres: {
    cpu: number;
    memory: number;
    storageSize: string;
  };
  clickhouse: {
    cpu: number;
    memory: number;
    storageSize: string;
  };
  redis: {
    cpu: number;
    memory: number;
    desiredCount: number;
  };
  rabbitmq: {
    cpu: number;
    memory: number;
    storageSize: string;
  };

  // Secrets (these should be updated in Secrets Manager after deployment)
  secrets: {
    nextAuthSecret: string;
    postgresUser: string;
    postgresPassword: string;
    postgresDb: string;
    clickhouseUser: string;
    clickhousePassword: string;
    rabbitmqUser: string;
    rabbitmqPassword: string;
    rabbitmqErlangCookie: string;
    aeadSecretKey: string;
    sharedSecretToken: string;
    awsAccessKeyId: string;
    awsSecretAccessKey: string;
    s3TracePayloadsBucket: string;
  };
}

export const developmentConfig: LaminarConfig = {
  region: 'us-east-1',
  environment: 'DEV',
  imageTag: 'latest',

  frontend: {
    cpu: 512,
    memory: 1024,
    desiredCount: 1,
  },
  appServer: {
    cpu: 1024,
    memory: 2048,
    desiredCount: 1,
  },
  postgres: {
    cpu: 512,
    memory: 1024,
    storageSize: '10Gi',
  },
  clickhouse: {
    cpu: 512,
    memory: 1024,
    storageSize: '20Gi',
  },
  redis: {
    cpu: 256,
    memory: 512,
    desiredCount: 1,
  },
  rabbitmq: {
    cpu: 512,
    memory: 1024,
    storageSize: '5Gi',
  },

  secrets: {
    nextAuthSecret: 'dev-secret',
    postgresUser: 'lmnr',
    postgresPassword: 'lmnr123',
    postgresDb: 'lmnr',
    clickhouseUser: 'default',
    clickhousePassword: 'clickhouse123',
    rabbitmqUser: 'admin',
    rabbitmqPassword: 'rabbitmq123',
    rabbitmqErlangCookie: 'rabbitmq-erlang-cookie',
    aeadSecretKey: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    sharedSecretToken: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    awsAccessKeyId: '<AWS_ACCESS_KEY_ID>',
    awsSecretAccessKey: '<AWS_SECRET_ACCESS_KEY>',
    s3TracePayloadsBucket: '<s3-bucket-name>',
  },
};

export const productionConfig: LaminarConfig = {
  region: 'us-east-1',
  environment: 'FULL',
  imageTag: 'latest',

  // Add your domain configuration here
  // domainName: 'laminar.example.com',
  // certificateArn: 'arn:aws:acm:...',

  frontend: {
    cpu: 2048,
    memory: 4096,
    desiredCount: 2,
  },
  appServer: {
    cpu: 2048,
    memory: 8192,
    desiredCount: 2,
  },
  postgres: {
    cpu: 2048,
    memory: 4096,
    storageSize: '100Gi',
  },
  clickhouse: {
    cpu: 2048,
    memory: 4096,
    storageSize: '200Gi',
  },
  redis: {
    cpu: 256,
    memory: 1024,
    desiredCount: 1,
  },
  rabbitmq: {
    cpu: 4096,
    memory: 4096,
    storageSize: '20Gi',
  },

  secrets: {
    nextAuthSecret: '<GENERATE_RANDOM_SECRET>',
    postgresUser: 'lmnr',
    postgresPassword: '<GENERATE_RANDOM_PASSWORD>',
    postgresDb: 'lmnr',
    clickhouseUser: 'default',
    clickhousePassword: '<GENERATE_RANDOM_PASSWORD>',
    rabbitmqUser: 'admin',
    rabbitmqPassword: '<GENERATE_RANDOM_PASSWORD>',
    rabbitmqErlangCookie: '<GENERATE_RANDOM_COOKIE>',
    aeadSecretKey: '<GENERATE_64_CHAR_HEX_KEY>',
    sharedSecretToken: '<GENERATE_64_CHAR_HEX_KEY>',
    awsAccessKeyId: '<AWS_ACCESS_KEY_ID>',
    awsSecretAccessKey: '<AWS_SECRET_ACCESS_KEY>',
    s3TracePayloadsBucket: '<s3-bucket-name>',
  },
};


