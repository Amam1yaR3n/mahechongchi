# A quicker, higher sequence, spreading across the hemisphere toward the outlet.
craft('branches',.58,[
 (342546,4.45,.55,1.19,2,270,6200,.005,.17,0),
 (677230,4.037,.41,.78,-5,212,4610,.009,.17,.099),
 (109360,.46,.54,.64,-2,139,1810,.038,.15,.017),
 (268862,10.17,.235,.82,-6,84,3810,.012,.102,.34)
],-23,ceiling=-6,post='equalizer=f=3700:t=q:w=1:g=-2,acompressor=threshold=.13:ratio=2:attack=1:release=47,alimiter=limit=.27:attack=1:release=35:level=false:latency=true')
