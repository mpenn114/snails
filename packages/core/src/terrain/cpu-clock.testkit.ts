/** CPU time used by this test worker in ms. Unlike wall time it does not grow when other tests share the machine. */
export function cpuMs(): number {
  const { process } = globalThis as unknown as {
    process: { cpuUsage(): { user: number; system: number } };
  };
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
}
