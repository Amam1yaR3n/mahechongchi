# First jagged fissure runs out from the point of entry.
craft('fault',.86,[
 (342546,4.034,.76,.54,-2,98,4400,.006,.27,0),
 (268055,4.173,.65,.56,-3,92,1760,.003,.21,.09),
 (567249,1.71,.76,.8,-12,284,3510,.05,.4,.1),
],-23.2,ceiling=-6,post='acompressor=threshold=.127:ratio=2:attack=2:release=60,alimiter=limit=.32:attack=1:release=60:level=false:latency=true')
