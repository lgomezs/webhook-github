export function parseDeployCommand(text) {
  const supraenv = text.match(/--supraenv\s+(\w+)/)?.[1];
  const env = text.match(/--env\s+(\w+)/)?.[1];

  return {
    SUPRAENVS: supraenv,
    ENVS: env
  };
}