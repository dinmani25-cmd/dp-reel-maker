import test from 'node:test';
import assert from 'node:assert/strict';
import {getSupportedMimeType,getExportSettings,validateExportBlob} from '../src/export.js';

test('prefers MP4 when an H.264 MP4 profile is supported',()=>{
  const Recorder={isTypeSupported:type=>type.startsWith('video/mp4;codecs=avc1.42')};
  assert.equal(getSupportedMimeType(Recorder),'video/mp4;codecs=avc1.42E01E,mp4a.40.2');
});
test('falls back to VP9 WebM when MP4 is unavailable',()=>{
  const Recorder={isTypeSupported:type=>type==='video/webm;codecs=vp9,opus'};
  assert.equal(getSupportedMimeType(Recorder),'video/webm;codecs=vp9,opus');
});
test('falls back to VP8 and then generic WebM in preference order',()=>{
  const Recorder={isTypeSupported:type=>type==='video/webm;codecs=vp8,opus'};
  assert.equal(getSupportedMimeType(Recorder),'video/webm;codecs=vp8,opus');
  const Generic={isTypeSupported:type=>type==='video/webm'};
  assert.equal(getSupportedMimeType(Generic),'video/webm');
});
test('returns empty mime type when no codec is supported',()=>{
  assert.equal(getSupportedMimeType({isTypeSupported:()=>false}),'');
  assert.equal(getSupportedMimeType(null),'');
});
test('provides correct 9:16 output dimensions and bitrates',()=>{
  assert.deepEqual(getExportSettings('720'),{width:720,height:1280,videoBitsPerSecond:6000000,audioBitsPerSecond:128000,resolution:'720'});
  assert.deepEqual(getExportSettings('1080'),{width:1080,height:1920,videoBitsPerSecond:10000000,audioBitsPerSecond:160000,resolution:'1080'});
  assert.deepEqual(getExportSettings('1440'),{width:1440,height:2560,videoBitsPerSecond:16000000,audioBitsPerSecond:192000,resolution:'1440'});
});
test('defaults unknown resolution to 720p',()=>{
  assert.equal(getExportSettings('4k').resolution,'720');
});
test('rejects empty video blobs',()=>{
  assert.equal(validateExportBlob({size:0,type:'video/mp4'}).ok,false);
});
test('rejects non-video blob types',()=>{
  assert.equal(validateExportBlob({size:100,type:'application/octet-stream'}).ok,false);
});
test('accepts MP4 and WebM exports and identifies extension',()=>{
  assert.deepEqual(validateExportBlob({size:100,type:'video/mp4'}),{ok:true,extension:'mp4',mimeType:'video/mp4'});
  assert.deepEqual(validateExportBlob({size:100,type:'video/webm'}),{ok:true,extension:'webm',mimeType:'video/webm'});
});
