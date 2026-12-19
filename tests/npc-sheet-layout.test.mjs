import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const template = readFileSync(
    new URL('../templates/actor/actor-npc-sheet.hbs', import.meta.url),
    'utf8'
);

test('a ficha de NPC reúne os deslocamentos ativos em pares de rótulo e valor', () => {
    assert.match(
        template,
        /<dl class="mm-speed-fields">\s*{{#each system\.movement as \|mvmnt\|}}\s*{{#if mvmnt\.active}}\s*<div class="mm-npc-speed-field">\s*<dt>{{mvmnt\.label}}:<\/dt>\s*<dd>{{mvmnt\.value}}<\/dd>/
    );
});
