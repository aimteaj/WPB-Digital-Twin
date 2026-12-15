import numpy as np
def pack(vertices):
    packed = np.empty((len(vertices), 8), dtype="<i2")
    packed[:, :4] = np.rint(vertices[:, :4] * [2, 64, 2, 1])
    packed[:, 4:6] = np.clip(np.rint(vertices[:, 8:10] * 16), -32767, 32767)
    rgba = packed.view("u1")[:, 12:]
    rgba[:, :3] = np.rint(np.clip(vertices[:, 12:15], 0, 1) * 255)
    rgba[:, 3] = np.rint(np.clip(vertices[:, 7], 0, 15.9) * 16)
    return packed

