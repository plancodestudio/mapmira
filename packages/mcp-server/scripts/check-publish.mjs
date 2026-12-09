// Run before `npm publish`: a local file: dependency would break the published package.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const server = JSON.parse(readFileSync(new URL('../server.json', import.meta.url), 'utf8'));
const problems = Object.entries(pkg.dependencies ?? {})
  .filter(([, spec]) => spec.startsWith('file:'))
  .map(([name, spec]) => `dependency ${name} is "${spec}"; publish it first and use a version range`);
if (server.version !== pkg.version || server.packages.some((p) => p.version !== pkg.version)) {
  problems.push('server.json versions differ from package.json');
}
if (problems.length) {
  console.error(`Not ready to publish:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
