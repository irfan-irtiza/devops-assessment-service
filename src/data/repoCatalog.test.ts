import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALERT_RULES,
  ENDPOINT_CONTRACTS,
  MONITORING_COMPONENTS,
  NAV_SECTIONS,
  REPO_FILES,
  filterRepoFiles,
} from './repoCatalog';

test('filterRepoFiles returns all entries when query is empty and category is all', () => {
  const result = filterRepoFiles(REPO_FILES, '', 'all');
  assert.equal(result.length, REPO_FILES.length);
});

test('filterRepoFiles filters by category and search keyword case-insensitively', () => {
  const alerts = filterRepoFiles(REPO_FILES, 'ALERTS.YML', 'observability');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].path, 'monitoring/prometheus/alerts.yml');
});

test('filterRepoFiles returns empty array when nothing matches', () => {
  const none = filterRepoFiles(REPO_FILES, 'nonexistent-xyz-token', 'all');
  assert.equal(none.length, 0);
});

test('catalog includes all 6 monitoring components, 5 alert rules, and 4 endpoint contracts', () => {
  assert.equal(NAV_SECTIONS.length, 6);
  assert.equal(MONITORING_COMPONENTS.length, 6);
  assert.equal(ALERT_RULES.length, 5);
  assert.equal(ENDPOINT_CONTRACTS.length, 4);
});
