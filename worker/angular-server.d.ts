declare module '*.mjs' {
  const worker: {
    fetch(request: Request): Response | Promise<Response | null> | null;
  };
  export default worker;
}
