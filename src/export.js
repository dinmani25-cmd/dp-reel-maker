const MP4_TYPES=[
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=avc1.640028,mp4a.40.2'
];
const WEBM_TYPES=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];

export function getSupportedMimeType(MediaRecorderCtor){
  if(!MediaRecorderCtor||typeof MediaRecorderCtor.isTypeSupported!=='function')return '';
  for(const type of [...MP4_TYPES,...WEBM_TYPES]){
    try{if(MediaRecorderCtor.isTypeSupported(type))return type}catch(e){}
  }
  return '';
}
export function getExportSettings(resolution='720'){
  const presets={
    '720':{width:720,height:1280,videoBitsPerSecond:6000000,audioBitsPerSecond:128000},
    '1080':{width:1080,height:1920,videoBitsPerSecond:10000000,audioBitsPerSecond:160000},
    '1440':{width:1440,height:2560,videoBitsPerSecond:16000000,audioBitsPerSecond:192000}
  };
  return {...(presets[String(resolution)]||presets['720']),resolution:String(resolution) in presets?String(resolution):'720'};
}
export function validateExportBlob(blob){
  if(!blob||typeof blob.size!=='number'||blob.size<=0)return {ok:false,reason:'The video file is empty'};
  const type=String(blob.type||'').toLowerCase();
  if(!type.startsWith('video/'))return {ok:false,reason:'The exported file is not recognized as video'};
  const extension=type.includes('mp4')?'mp4':type.includes('webm')?'webm':null;
  if(!extension)return {ok:false,reason:'The video format is not supported'};
  return {ok:true,extension,mimeType:type};
}
