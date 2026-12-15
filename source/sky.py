from PIL import Image
import numpy as np
a=np.array(Image.open('portable/sky.jpg').resize((8192,2048)),dtype='f')/255
a=.62*a*a/np.maximum(1-a*a,.01)
out=np.ones((2051,8192,4),'f2');out[:2048,:,:3]=a;out[2048:]=out[2047];out.tofile('data/sky.rgba16')
