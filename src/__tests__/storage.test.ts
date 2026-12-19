import { describe, expect, it } from 'vitest';
import { createSampleProject } from '../data/sampleFamily';
import { parseProjectJson, serializeProjectJson } from '../utils/storage';

describe('storage JSON export/import validation', () => {
  it('round-trips a valid FamilyProject cleanly', () => {
    const sample = createSampleProject();
    const json = serializeProjectJson(sample);
    const { project, error } = parseProjectJson(json);
    expect(error).toBeUndefined();
    expect(project).toBeDefined();
    expect(project?.name).toBe(sample.name);
    expect(project?.people).toHaveLength(14);
  });

  it('rejects malformed JSON and invalid payloads', () => {
    const badJson = parseProjectJson('{not valid json');
    expect(badJson.error).toBeDefined();
    expect(badJson.project).toBeUndefined();

    const badSchema = parseProjectJson(JSON.stringify({ name: 'test', people: [{ bad: true }] }));
    expect(badSchema.error).toBeDefined();
    expect(badSchema.project).toBeUndefined();
  });
});
