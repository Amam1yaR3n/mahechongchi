# Real mountain detonation. Start on the first pressure front at 60 ms.
craft('burst',3.58,[
 (251401,.057,3.58,.83,-1,41,7500,.002,1.24,0),
 (560510,3.014,2.83,.574,-3,34,254,.009,1.2,.037),
 (512243,6.61,1.6,.87,-4,176,5880,.006,.73,.004),
 (251401,.089,3.22,.508,-5,32,385,.14,1.75,.122),
],-18.1,ceiling=-3.6,post='equalizer=f=306:w=1.1:t=q:g=-2,acompressor=threshold=.26:ratio=2:attack=4:release=94,alimiter=limit=.42:attack=1.5:release=65:level=false:latency=true,afade=t=out:st=0.215:d=3.365:curve=qua')
