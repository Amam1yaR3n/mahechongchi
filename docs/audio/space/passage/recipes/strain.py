# The final squeeze. Rising harmonics and a reversed detonation collapse into a
# 136 ms pocket of quiet before the visible flash.
craft('strain',.424,[
 (496836,5.27,.424,.99,-6,134,2100,.31,.024,0,'areverse'),
 (543627,68.09,.419,.65,-8,45,237,.35,.021,.004),
 (560510,3.029,.395,.73,-6,42,501,.31,.014,.027,'areverse'),
 (251401,.084,.325,1.26,-1,330,5200,.28,.019,.096,'areverse'),
 (73678,.28,.331,1.422,-6,527,1610,.295,.023,.088,'areverse')
],-18.4,ceiling=-5.5,post='afade=t=in:d=0.368:curve=qsin,equalizer=f=275:w=1.2:t=q:g=-2,alimiter=limit=.65:attack=1.5:release=38:level=false:latency=true')
