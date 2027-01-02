import { registerAgentCommands } from './agent';
import { registerAuthCommands } from './auth';
import { registerBillingCommands } from './billing';
import { buildCommands } from './build';
import { registerClusterCommands } from './cluster';
import { registerCostCommands } from './cost';
import { registerDomainCommands } from './domain';
import { registerEnvironmentCommands } from './environment';
import { registerLambdaCommands } from './lambda';
import { registerMarketplaceCommands } from './marketplace';
import { registerPluginCommands } from './plugin';
import { registerProjectCommands } from './project';
import { registerMcpCommands } from './proxy';
import { registerRabbitMqCommands } from './rabbitmq';
import { registerRepoCommands } from './repo';
import { registerRunnerCommands } from './runner';
import { registerSetupCommands } from './setup';
import { startCommands } from './start';
import { registerTokenCommands } from './token';
import { registerCronTriggerCommands } from './triggers/cron';
import { registerMessageQueueTriggerCommands } from './triggers/message-queue';
import { registerWorkflowCommands } from './workflow';
import { registerWorkspaceCommands } from './workspace';

export const commands = [
  registerAuthCommands,
  registerSetupCommands,
  registerLambdaCommands,
  registerProjectCommands,
  buildCommands,
  registerEnvironmentCommands,
  registerMcpCommands,
  startCommands,
  registerCronTriggerCommands,
  registerMessageQueueTriggerCommands,
  registerClusterCommands,
  registerRabbitMqCommands,
  registerPluginCommands,
  registerRunnerCommands,
  registerWorkspaceCommands,
  registerWorkflowCommands,
  registerDomainCommands,
  registerMarketplaceCommands,
  registerRepoCommands,
  registerCostCommands,
  registerAgentCommands,
  registerTokenCommands,
  registerBillingCommands,
];
