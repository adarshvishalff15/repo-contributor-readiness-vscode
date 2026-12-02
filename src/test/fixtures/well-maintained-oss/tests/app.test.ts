import assert from 'node:assert/strict';
import { version } from '../src/index';

assert.equal(version(), '1.0.0');
