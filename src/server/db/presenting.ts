import { Pool, type PoolClient } from "pg";

/** A connection that sees the world as an audience may. Each one is checked before its first use, so a mistake shows an error and never a secret. */
export const presentingPool = (connectionString: string) => new Pool({
  connectionString, max: 5, options: "-c search_path=presenting,public -c default_transaction_read_only=on",
  verify: (client: PoolClient, done: (error?: Error) => void) => {
    client.query("select current_setting('transaction_read_only') as locked, to_regclass('entries')::oid = to_regclass('presenting.entries')::oid as filtered").then(({ rows: [r] }) => done((r as { locked: string }).locked === "on" && (r as { filtered: boolean }).filtered ? undefined : new Error("The presentation connection isn’t set up right.")), done);
  },
} as ConstructorParameters<typeof Pool>[0]);
