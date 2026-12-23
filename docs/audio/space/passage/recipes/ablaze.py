# Narrow incandescent hiss under the faster crackle. The pass controls exposure.
craft('ablaze',3.25,[
    (563765,4.23,3.81,.69,-1,84,1480,.095,.3,0),
    (563765,10.41,3.81,1.56,0,540,7300,.04,.39,0),
    (563765,2.16,3.81,.41,-7,55,165,.2,.26,0),
],-22.8,ceiling=-6,loop=.56,post='acompressor=threshold=.11:ratio=2:attack=2:release=64:detection=peak')
