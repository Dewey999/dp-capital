"""New selection diagnostics on existing, locally generated OOS frames only."""
import sys
from pathlib import Path
import pandas as pd
from compare import selection
for side in ['put','call']:
    a=pd.read_pickle(Path(sys.argv[1])/(side+'.pkl'))
    models=['Production']
    if side=='put':
        a['Mix50']=.5*(a.HAR_range+a.Wide5)
        a['HAR75']=.75*a.HAR_range+.25*a.Wide5
        models+=['Wide5','HAR_range','Mix50','HAR75']
    else:
        a['QCB_HAR']=.75*a.QCB+.25*a.HAR_range
        models+=['QCB','HAR_range','QCB_HAR']
    selection(a[a.dte.isin([4,7])],models,side)
