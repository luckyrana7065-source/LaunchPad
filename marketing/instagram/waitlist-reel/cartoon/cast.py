"""Our characters. All original."""
from rig import Toon

CAST = {
    'aman': dict(skin='#C98A5E', hair='short', hc='#2A1A17', top='#EA580C', chin=0.5, outfit='hoodie', iris='#5B3418'),
    'mummy': dict(skin='#C88C60', hair='bun', hc='#2B2328', top='#BE185D', outfit='saree', trim='#F6B73C', female=True, wide=1.08, chin=0.7, nose=1.1, age=1, body=1.08, iris='#4A2A14', extras=('specs', 'bindi', 'earrings', 'necklace'), lip='#A8323E'),
    'hr1': dict(skin='#DDA27A', hair='long', hc='#33201A', top='#4338CA', outfit='blazer', female=True, iris='#5B3418', extras=('lanyard', 'earrings'), lip='#C2384B'),
    'hr2': dict(skin='#B97C52', hair='bald', hc='#2A2024', top='#1E293B', outfit='blazer', wide=1.08, chin=0.8, nose=1.3, brow=1.25, body=1.15, iris='#3B2412', extras=('lanyard', 'specs', 'tache')),
    'hr3': dict(skin='#C98A5E', wide=0.97, hair='topbun', hc='#2A1A17', top='#7C3AED', outfit='blazer', female=True, iris='#4A2A14', extras=('lanyard', 'specs'), lip='#B4304A'),
    'hr4': dict(skin='#A9714B', chin=0.9, wide=0.96, nose=1.2, brow=1.2, hair='neat', hc='#221614', top='#0F766E', outfit='shirt', iris='#3B2412', extras=('lanyard',)),
    'hr5': dict(skin='#DDA27A', hair='bob', hc='#4A2511', top='#9D174D', outfit='blazer', female=True, iris='#6B4A1E', extras=('lanyard',), lip='#C2384B'),
    'papa': dict(skin='#B97C52', hair='neat', hc='#77727C', top='#EADFC6', outfit='kurta', trim='#8A5A34', wide=1.06, chin=0.9, nose=1.35, brow=1.4, body=1.14, iris='#3B2412', extras=('specs', 'tache')),
    'chintu': dict(skin='#D9A07A', hair='neat', hc='#2A1A17', top='#1D4ED8', outfit='blazer', wide=1.05, chin=0.4, nose=0.95, iris='#5B3418', extras=('specs',)),
    'rohan': dict(skin='#B97C52', hair='messy', hc='#2A1C1C', top='#64748B', chin=0.6, nose=1.12, brow=1.15, outfit='hoodie', iris='#4A2A14', extras=('stubble',)),
    'priya': dict(skin='#DDA27A', hair='long', hc='#33201A', top='#F2B705', outfit='kurta', trim='#C2410C', female=True, iris='#6B3F1A', extras=('earrings',), lip='#C2384B'),
}


def make(name, **over):
    return Toon(name, **{**CAST[name], **over})
