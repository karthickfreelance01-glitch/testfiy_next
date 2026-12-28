/** The parts of the `pg` driver this app uses directly (it ships without type declarations). */
declare module "pg" {
  const pg: {
    types: { setTypeParser(oid: number, parse: (value: string | null) => unknown): void };
  };
  export default pg;
}
