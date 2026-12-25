import assert from 'node:assert/strict';
import { test } from 'node:test';
import { branch, byCode, byName, compare, dayOf, key, likely, listed, usual } from '../site/receipt.js';

const shop = { days: [100, 130, 160, 190] }, info = (...h) => ({ h });

test('cena sa provere tog dana je tačna, a između dve provere važe obe', () => {
  const p = info([100, 200], [160, 220]);
  assert.deepEqual([listed(p, shop, 160).exact, listed(p, shop, 160).prices], [true, [220]]);
  assert.deepEqual([listed(p, shop, 145).exact, listed(p, shop, 145).prices, listed(p, shop, 145).days], [false, [200, 220], [130, 160]]);
  assert.deepEqual(listed(p, shop, 195).days, [190]); // newer than the last list
  assert.equal(listed(p, shop, 99), null); // older than the first one
});
test('proizvod kog tada nije bilo u cenovniku nema zvaničnu cenu', () => {
  assert.equal(listed(info([160, 220]), shop, 100), null);
  assert.equal(listed(info([100, 200], [130, 0]), shop, 130), null);
});
test('naplaćeno više, manje i isto', () => {
  const p = info([100, 200], [160, 220]);
  assert.deepEqual([200, 230, 150].map(c => compare(c, p, shop, 130).state), ['same', 'more', 'less']);
  assert.deepEqual([200, 220, 210, 221].map(c => compare(c, p, shop, 145).state), ['same', 'same', 'between', 'more']);
  assert.equal(compare(230, p, shop, 160).by, 10);
  assert.equal(compare(200, p, shop, 50).state, 'unknown');
});
test('naplaćena redovna cena dok u cenovniku traje akcija', () => {
  const p = info([100, 200, 150, 95, 110], [130, 200]);
  assert.equal(compare(200, p, shop, 105).state, 'more'); // the list promises the sale until day 110
  assert.equal(compare(200, p, shop, 115).state, 'same');
});
test('popust se poredi sa uobičajenom cenom, a ne sa precrtanom', () => {
  const fake = compare(100, info([100, 100], [190, 150, 100, 185, 195]), shop, 190).sale;
  assert.deepEqual([Math.round(fake.says * 100), fake.usual, fake.real], [33, 100, 0]);
  assert.equal(compare(90, info([100, 100], [190, 100, 90, 185, 195]), shop, 190).sale.real.toFixed(2), '0.10');
  assert.equal(compare(100, info([100, 100]), shop, 190).sale, undefined);
  assert.equal(usual(info([190, 100]), shop, 190), 0); // nothing is known about the time before
});
test('barkod, šifra sa vage i barkod upisan u naziv', () => {
  assert.deepEqual(byCode({ gtin: '08600043039801', name: '' }, 'maxi'), ['8600043039801']);
  assert.deepEqual(byCode({ gtin: '28206440', name: '' }, 'maxi'), ['28206440', 'maxi-2820644']);
  assert.deepEqual(byCode({ name: '862601 MILKA WHITE 90G ( EAN: 7622202265662 ) /kom' }, 'leon'), ['7622202265662']);
  assert.deepEqual(byCode({ name: 'HLEB' }, 'leon'), []);
});
test('prepoznavanje po nazivu, onako kako ga kase pišu', () => {
  const names = { 'TP KAMILICA 3SL 150L 10 1 NATUR': 'a', BANANA: 'b', 'KESA ZA SMECE 35L 30 1': 'c', 'KESA ZA SMECE 35L 30 1 PLAVA': 'd', 'SAPUN DAISY MED KOKOS 1L': 'e', 'SAPUN DAISY MED MLEKO 1L': 'f', 'BESKVASNI HLEB MK16 400G': 'g', 'SAVA HLEB T 500 ELEKTRO': 'h', 'MLEKO UHT 1L': 'i j' };
  const id = name => byName(name, names).join();
  assert.deepEqual(['BANANA                            KG', 'KESA ZA SMECE  35L 30/1  KOM', 'TP KAMILICA 3SL 150L KOM', 'Beskvasni hleb/KOM/7011623', '50995 SAVA HLEB T-500 ELEKTRO /kom', '[50995] SAVA HLEB T-500 ELEKTRO [KOM]', 'MLEKO UHT 1L (KOM)'].map(id), ['b', 'c', 'a', 'g', 'h', 'h', 'i,j']);
  assert.deepEqual([id('SAPUN DAISY MED KOM'), id('BAN'), id('ХЛЕБ'), id('constructor')], ['', '', '', '']); // more than one, too short, not known
});
test('predlozi za skraćen naziv', () => {
  const names = { 'CAJNA KOBASICA MK16 300G': 'a', 'CAJNA KOBASICA NAREZAK MK24 100G': 'b', 'DIMLJ ZACINJENI SIR U LISTIC MK16 150G': 'c', 'GRILL KOBASICA MK8 400G': 'd', 'MLEKO 1L': 'e' };
  assert.deepEqual(likely('Čajna kobasica/KOM/0227727', names), ['a', 'b', 'd']);
  assert.deepEqual(likely('Dimlj. zač. sir/KOM/7002829', names), ['c']);
  assert.deepEqual([likely('ХЛЕБ', names), likely('Upaljač', names), likely('NALEPNICE 1L', names)], [[], [], []]);
});
test('ista pravila za naziv kao u pipeline/names.py', () => {
  assert.deepEqual(['Čajna  kob. ĐURĐEVAK 100g', 'KESA 30/1 KOM', ' šećer,žuti-1kg '].map(key), ['CAJNA KOB DURDEVAK 100G', 'KESA 30 1 KOM', 'SECER ZUTI 1KG']);
});
test('prodavnica iz naziva na računu', () => {
  const maxi = ['Maxi', 'Mega Maxi', 'Shop&Go'].map(name => ({ name })), idea = ['IDEA', 'Roda', 'Mercator'].map(name => ({ name }));
  assert.deepEqual(['1002403-217 - Maxi Big Cee', '1-Mega Maxi 3', '5 - Shop and Go', '7-nepoznato'].map(p => branch(p, maxi).name), ['Maxi', 'Mega Maxi', 'Shop&Go', 'Maxi']);
  assert.deepEqual(['1108934-Roda Megamarket 345', '1004642-307 - Prodavnica'].map(p => branch(p, idea).name), ['Roda', 'IDEA']); // "Prodavnica" contains "roda"
});
test('dan se računa po vremenu u Srbiji', () => assert.deepEqual(['2026-01-02T10:00:00Z', '2026-01-01T23:30:00.5Z', '2026-07-01T21:59:00Z'].map(t => dayOf(t, '2026-01-01')), [1, 1, 181]));
