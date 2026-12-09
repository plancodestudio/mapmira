#!/usr/bin/env node
// Writes src/tool-schemas.json (tool input schemas) and test/fixtures/examples.json from the Mapmira
// OpenAPI contract. Tool names and descriptions live in src/tools.js; this script only derives the
// input schemas, as plain JSON Schema with short descriptions.
//
//   node scripts/generate-tools.mjs [path/to/openapi.json]   (default: ../client-js/contract/openapi.json)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOOLS } from '../src/tools.js';

const here = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
let spec = JSON.parse(readFileSync(process.argv[2] ?? here('../client-js/contract/openapi.json'), 'utf8'));
if (spec.contract) spec = spec.contract;

const deref = (s) => (s?.$ref ? deref(spec.components[s.$ref.split('/')[2]][s.$ref.split('/').pop()]) : s);

/** First sentence of the first paragraph, without trailing detail. */
function short(text) {
  if (!text) return undefined;
  const para = text.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  const sentence = para.match(/^.+?[.!?](?=\s+[A-Z]|$)/)?.[0] ?? para;
  return sentence.length < para.length && sentence.length >= 20 ? sentence : para;
}

/** OpenAPI 3.0 schema -> JSON Schema: refs inlined, object allOf merged, formats and examples dropped. */
function toJsonSchema(input) {
  const s = deref(input);
  if (s.allOf && s.allOf.every((part) => (deref(part).type ?? 'object') === 'object' && !deref(part).allOf)) {
    const parts = s.allOf.map(deref);
    return toJsonSchema({
      type: 'object',
      description: s.description ?? parts.find((p) => p.description)?.description,
      properties: Object.assign({}, ...parts.map((p) => p.properties)),
      required: parts.flatMap((p) => p.required ?? []),
      additionalProperties: false,
    });
  }
  const out = {};
  if (s.type) out.type = s.nullable ? [s.type, 'null'] : s.type;
  const description = short(input.description ?? s.description);
  if (description) out.description = description;
  for (const k of ['enum', 'default', 'minimum', 'maximum', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern']) {
    if (s[k] !== undefined) out[k] = s[k];
  }
  if (s.oneOf || s.anyOf) out[s.oneOf ? 'oneOf' : 'anyOf'] = (s.oneOf ?? s.anyOf).map(toJsonSchema);
  if (s.items) out.items = toJsonSchema(s.items);
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toJsonSchema(v)]));
    if (s.required?.length) out.required = [...new Set(s.required)];
    out.additionalProperties = false;
  }
  return out;
}

const operations = {};
for (const [path, item] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(item)) operations[op.operationId] = { path, method: method.toUpperCase(), op };
}

const schemas = {};
const examples = {};
for (const [name, tool] of Object.entries(TOOLS)) {
  const { op, path, method } = operations[tool.operationId] ?? {};
  if (!op) throw new Error(`Unknown operationId ${tool.operationId} for tool ${name}`);
  const body = op.requestBody?.content?.['application/json'];
  let schema;
  if (body) {
    schema = toJsonSchema(body.schema);
  } else {
    const params = (op.parameters ?? []).map(deref).filter((p) => p.in === 'query');
    schema = {
      type: 'object',
      properties: Object.fromEntries(params.map((p) => [p.name, toJsonSchema({ ...p.schema, description: p.description })])),
      additionalProperties: false,
    };
    const required = params.filter((p) => p.required).map((p) => p.name);
    if (required.length) schema.required = required;
  }
  delete schema.description;
  schemas[name] = schema;
  const ok = Object.entries(op.responses).find(([code]) => code.startsWith('2'))[1];
  examples[tool.operationId] = { method, path, request: body?.example ?? null, response: ok.content?.['application/json']?.example ?? null };
}

writeFileSync(here('src/tool-schemas.json'), JSON.stringify({ contractVersion: spec.info.version, schemas }, null, 2) + '\n');
mkdirSync(here('test/fixtures'), { recursive: true });
writeFileSync(here('test/fixtures/examples.json'), JSON.stringify(examples, null, 2) + '\n');
console.log(`Wrote input schemas for ${Object.keys(schemas).length} tools from contract ${spec.info.version}.`);
