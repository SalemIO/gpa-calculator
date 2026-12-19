/* Executed in a dedicated worker. The model, engine and PNG bytes arrive from
   the main thread. Recognition never sends the image to a server. */
self.onmessage = async ({data}) => {
  try {
    let last=-1;
    const core=await TesseractCore({
      wasmBinary:new Uint8Array(data.binary),
      print:()=>{},printErr:()=>{},
      TesseractProgress(p){
        const n=Math.max(0,Math.min(100,Math.round(p)));
        if(n!==last){ last=n; self.postMessage({percent:n}); }
      }
    });
    core.FS.writeFile('/eng.traineddata',new Uint8Array(data.language));
    const api=new core.TessBaseAPI();
    if(api.Init(null,'eng',1,undefined)===-1)throw Error('Model unavailable');
    core.FS.writeFile('/input',new Uint8Array(data.png));
    api.SetVariable('user_defined_dpi','240');
    api.SetVariable('tessedit_pageseg_mode','6');
    api.SetVariable('preserve_interword_spaces','1');
    if(api.SetImageFile(1,0)===1)throw Error('Image unavailable');
    api.Recognize(null);
    const tsv=api.GetTSVText(),text=api.GetUTF8Text();
    api.End();
    self.postMessage({tsv,text});
  } catch { self.postMessage({failed:true}); }
};
