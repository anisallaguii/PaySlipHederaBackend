import {
  AccountId,
  Client,
  PrivateKey,
  TopicMessageSubmitTransaction,
  TokenId,
  TransferTransaction
} from "@hashgraph/sdk";
import { env } from "../config/env.js";

let cachedClient: Client | null = null;

function getHederaClient() {
  if (cachedClient) return cachedClient;

  try {
    const client = env.HEDERA_NETWORK === "mainnet" ? Client.forMainnet() : Client.forTestnet();
    client.setOperator(
      AccountId.fromString(env.HEDERA_OPERATOR_ID),
      PrivateKey.fromString(env.HEDERA_OPERATOR_KEY)
    );
    cachedClient = client;
    return client;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Hedera client init failed. Check HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY in backend/.env. Details: ${detail}`
    );
  }
}

export async function lockEscrow(
  clientAccountId: string,
  protocolVaultId: string,
  amount: number
) {
  const hederaClient = getHederaClient();
  const tx = await new TransferTransaction()
    .addTokenTransfer(TokenId.fromString(env.HEDERA_ESCROW_TOKEN_ID), AccountId.fromString(clientAccountId), -amount)
    .addTokenTransfer(TokenId.fromString(env.HEDERA_ESCROW_TOKEN_ID), AccountId.fromString(protocolVaultId), amount)
    .execute(hederaClient);
  const receipt = await tx.getReceipt(hederaClient);
  return {
    txId: tx.transactionId?.toString() ?? null,
    status: receipt.status.toString()
  };
}

export async function releaseEscrow(
  protocolVaultId: string,
  freelancerAccountId: string,
  amount: number
) {
  const hederaClient = getHederaClient();
  const tx = await new TransferTransaction()
    .addTokenTransfer(TokenId.fromString(env.HEDERA_ESCROW_TOKEN_ID), AccountId.fromString(protocolVaultId), -amount)
    .addTokenTransfer(TokenId.fromString(env.HEDERA_ESCROW_TOKEN_ID), AccountId.fromString(freelancerAccountId), amount)
    .execute(hederaClient);
  const receipt = await tx.getReceipt(hederaClient);
  return {
    txId: tx.transactionId?.toString() ?? null,
    status: receipt.status.toString()
  };
}

export async function publishContractEvent(payload: Record<string, unknown>) {
  const hederaClient = getHederaClient();
  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(env.HEDERA_HCS_TOPIC_ID)
    .setMessage(JSON.stringify(payload))
    .execute(hederaClient);
  const receipt = await tx.getReceipt(hederaClient);
  return {
    txId: tx.transactionId?.toString() ?? null,
    status: receipt.status.toString()
  };
}
