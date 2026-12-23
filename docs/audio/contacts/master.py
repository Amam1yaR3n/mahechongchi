import re, json, subprocess
def master(data,rate,path,target=-28):
    args=['ffmpeg','-nostats','-hide_banner','-y','-f','f32le','-ar',str(rate),'-ac','1','-i','-','-af']
    norm=f'loudnorm=I={target}:LRA=17:TP=-3:print_format=json'
    def render(filters,outputs):
        result=subprocess.run(args+[filters]+outputs,input=data.astype('<f4').tobytes(),capture_output=True,check=True)
        return json.loads(re.search(rb'{[^{}]*input_i[^{}]*}',result.stderr)[0])
    m=render(norm,['-f','null','-'])
    final=render(norm+':linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}'.format(**m),['-ar','48000','-c:a','pcm_s24le',str(path)])
    result=subprocess.run(['ffmpeg','-nostats','-i',path,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,check=True,text=True).stderr.split('Summary:')[-1]
    print(m['input_i'],'→',re.search(r'I:\s*([-\d.]+)',result)[1],'LUFS,',re.search(r'Peak:\s*([-\d.]+)',result)[1],'dBTP',final['normalization_type'])
