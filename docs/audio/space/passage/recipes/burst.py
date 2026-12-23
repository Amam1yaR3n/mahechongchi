# Detonation at the centre. Keep the sub and the body of the blast in both
# channels. Independent crust transients open outwards as the plates separate.
craft('burst',3.58,[
 (251401,.073,3.58,.488,0,39,2650,.001,1.67,0),
 (560510,3.032,1.85,.988,2,48,206,.002,1.09,0),
 (446753,2.108,2.63,1.16,4,35,146,.014,1.37,.009),
 (446753,4.88,2.95,.813,5,65,316,.132,1.92,.087),
 # A brittle centre and two successive splits. Avoid simultaneous mirrored copies.
 (512243,6.683,.64,.775,-4,345,5320,.002,.38,.016),
 (251401,.074,2.95,.736,0,142,4740,.003,1.71,.057,'anull',(1,.055)),
 (560510,8.046,2.15,.609,0,152,3550,.004,1.49,.094,'anull',(.05,1)),
 (512243,4.145,1.14,.461,-3,205,2940,.014,.78,.236,'anull',(.11,1)),
 (512243,2.644,1.62,.44,-2,164,2480,.035,.92,.344,'anull',(1,.13)),
],-14.35,ceiling=-2.35,channels=2,
 post="equalizer=f=81:w=0.95:t=q:g=2.4,equalizer=f=340:w=1.1:t=q:g=-1.25,acompressor=threshold=.31:ratio=1.7:attack=14:release=108,alimiter=limit=.64:attack=1.5:release=53:level=false:latency=true,asetnsamples=n=96:p=0,volume='1+0.22*clip((0.185-t)/0.125,0,1)-0.32*clip((t-0.39)/0.46,0,1)':eval=frame,afade=t=out:st=0.36:d=3.22:curve=tri")
