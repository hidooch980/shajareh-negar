import { describe, expect, it } from 'vitest';
import { createSampleProject } from '../data/sampleFamily';
import {
  decryptProjectBackup,
  ENCRYPTED_BACKUP_FORMAT,
  ENCRYPTED_BACKUP_ITERATIONS,
  encryptProjectBackup,
} from '../utils/encryptedBackup';

describe('encryptedBackup (v8.0 AES-256-GCM + PBKDF2-SHA256)', () => {
  it('encrypts and decrypts a full family project round-trip', async () => {
    const project = createSampleProject();
    const rawEnc = await encryptProjectBackup(project, 'MySecretPass#1405');

    const envelope = JSON.parse(rawEnc);
    expect(envelope.format).toBe(ENCRYPTED_BACKUP_FORMAT);
    expect(envelope.alg).toBe('AES-256-GCM');
    expect(envelope.kdf).toBe('PBKDF2-SHA256');
    expect(envelope.iterations).toBe(ENCRYPTED_BACKUP_ITERATIONS);
    expect(typeof envelope.salt).toBe('string');
    expect(typeof envelope.iv).toBe('string');
    expect(typeof envelope.ciphertext).toBe('string');
    // Plaintext member names must NOT leak into ciphertext JSON
    expect(rawEnc).not.toContain(project.people[0].fullName);

    const { project: restored, error } = await decryptProjectBackup(rawEnc, 'MySecretPass#1405');
    expect(error).toBeUndefined();
    expect(restored).not.toBeNull();
    expect(restored?.name).toBe(project.name);
    expect(restored?.people.length).toBe(project.people.length);
    expect(restored?.people[0].fullName).toBe(project.people[0].fullName);
  });

  it('rejects wrong password and tampered ciphertext cleanly', async () => {
    const project = createSampleProject();
    const rawEnc = await encryptProjectBackup(project, 'CorrectPass123');

    const wrong = await decryptProjectBackup(rawEnc, 'WrongPass999');
    expect(wrong.project).toBeNull();
    expect(wrong.error).toBeTruthy();

    // Tamper with ciphertext
    const parsed = JSON.parse(rawEnc);
    parsed.ciphertext = parsed.ciphertext.slice(0, -4) + 'AAAA';
    const tampered = await decryptProjectBackup(JSON.stringify(parsed), 'CorrectPass123');
    expect(tampered.project).toBeNull();
    expect(tampered.error).toBeTruthy();
  });
});
