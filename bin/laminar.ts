#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { LaminarStack } from '../lib/laminar-stack';

const app = new cdk.App();

new LaminarStack(app, 'LaminarStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  description: 'Laminar platform deployment on AWS Fargate',
});

app.synth();

