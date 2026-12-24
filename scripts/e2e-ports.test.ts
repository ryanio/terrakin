import { type AddressInfo, createServer } from "node:net";
import { expect, it } from "vitest";
import { portsTaken } from "../e2e/ports";

it("names a port another program holds, and is quiet once it's free", async () => {
  const other = createServer();
  await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
  const { port } = other.address() as AddressInfo;
  expect(await portsTaken([port])).toMatch(new RegExp(`port ${port} .*TERRAKIN_E2E_PORT=`));
  await new Promise((resolve) => other.close(resolve));
  expect(await portsTaken([port])).toBeUndefined();
});
