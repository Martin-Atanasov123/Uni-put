# python qr.py  →  qr-uniput.png (QR към https://uniput.eu в цветовете на сайта)
# Тъмни модули върху лайм; полето около кода идва от плочката в слайда.
import os
import qrcode

qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=24, border=0)
qr.add_data("https://uniput.eu")
qr.make(fit=True)
img = qr.make_image(fill_color="#08111F", back_color="#C9F27E")
img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), "qr-uniput.png"))
print("qr-uniput.png", img.size)
