# The exit is a compact, brighter pop, without the main blast's sub tail.
craft('breakout',.316,[
 (350750,.45,.297,1.18,-5,148,6300,.002,.12,0),
 (560510,8,.316,1.53,-5,112,2400,.003,.206,0),
 (563765,16.22,.272,1.4,-4,890,7340,.009,.16,.03),
 (625740,34.32,.24,1.13,-6,455,6570,.005,.15,.033)
],-20,ceiling=-6,post='acompressor=threshold=.24:ratio=2:attack=2:release=50,alimiter=limit=.47:attack=1:release=50:level=false:latency=true')
