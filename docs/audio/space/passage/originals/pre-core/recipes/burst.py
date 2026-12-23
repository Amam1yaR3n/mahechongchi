# Align the stone shear and first pressure front on the flash. A low pressure
# pulse follows 13 ms later. Pull back after the first 100 ms for the debris.
craft('burst',3.58,[
 (251401,.073,3.58,.79,0,44,7580,.001,1.2,0),
 (512243,6.685,.48,1.09,-2,510,7900,.001,.34,0),
 (560510,3.029,2.84,.79,2,38,298,.004,1.32,.013),
 (251401,.085,3.31,.53,-5,33,415,.079,1.84,.076),
 (560510,8.039,.56,1.24,-4,730,5100,.004,.43,.043),
],-17.9,ceiling=-1.9,post="equalizer=f=335:w=1.1:t=q:g=-2.5,acompressor=threshold=.29:ratio=1.8:attack=12:release=105,alimiter=limit=.43:attack=1:release=40:level=false:latency=true,asetnsamples=n=96:p=0,volume='1-0.34*clip((t-0.102)/0.119,0,1)':eval=frame,afade=t=out:st=0.27:d=3.31:curve=qua")
