import pandas as pd
for s in ['put','call']:
    def read(k):return pd.read_csv('results/'+s+'-'+k+'.csv')
    a=read('fixed')
    print(s.upper(),'log loss gains vs production')
    print(a.pivot(index='model',columns='group',values='gain')[['all','weekly','up','down','shock','ordinary']].round(3).to_string())
    print(a[a.group=='weekly'][['model','n','ece','bias','brier']].round(4).to_string(index=False))
    b=read('intervals')
    print(b[(b.block==10)&(b.ref!='Production')].round(3).to_string(index=False))
    c=read('episodes')
    print(c[c.tag==('up' if s=='call' else 'down')].round(3).to_string(index=False))
    print(read('selection')[['model','target','observed','distance','vsProd','vsLeader','lo','hi']].round(3).to_string(index=False))
