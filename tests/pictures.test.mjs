import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICONS, address, small, source } from '../site/pictures.js';

test('adresa slike se sklapa iz barkoda i kratke oznake', () => {
  assert.equal(address('5449000051981', 'fen.97', 200), 'https://images.openfoodfacts.org/images/products/544/900/005/1981/front_en.97.200.jpg');
  assert.equal(address('80785385', 'fen.50', 400), 'https://images.openfoodfacts.org/images/products/000/008/078/5385/front_en.50.400.jpg');
  assert.equal(source('3065890104440', 'ede.3'), 'https://world.openpetfoodfacts.org/product/3065890104440');
});

test('mala slika je sa našeg sajta kad je imamo', () => {
  assert.equal(small('80785385', 'Fen.50'), 'i/80785385.webp');
  assert.equal(small('80785385', 'fen.50'), address('80785385', 'fen.50', 100));
  assert.equal(address('80785385', 'Fen.50', 400), address('80785385', 'fen.50', 400));
});

test('svaka kategorija ima znak', () => assert.equal(ICONS.filter(Boolean).length, 25));
