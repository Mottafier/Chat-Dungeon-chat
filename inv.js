/* Chat Dungeon: the Drops tab as an inventory of item cards (Mott 2026-12-14). Viewers collect cards from item boxes
   (a daily box, a streak box on the fifth day in a row, a box that drops on one chatter now and then while a stream is
   live) and send one into the streamer's game for Juice.
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX. Nothing shows until the database
   answers inv_state with inv:true (its "Item boxes and the item inventory" section), or the page is opened with
   ?inv=demo (pretend, nothing saved): until then the jars of drops.js stay.
   Database (every answer is the inventory's json):
     inv_state(q_code,q_name,q_token) -> {inv:true, account, items:[{thing,n,new,name,text,by,grade,cost,sprite}],
                                          boxes:[{id,kind}], daily:{done,ready}, points, cap}
     inv_open(q_name,q_token,q_box)   -> the same + got:[card]
     inv_daily(q_name,q_token)        -> the same + got:[card, card with streak:true on day five]
     inv_send(q_code,q_name,q_token,q_thing) -> the same + points, request (the row to follow)
     inv_seen(q_name,q_token)         -> the NEW marks go
   Every class and id here starts with iv: the page styles short names of its own.
   Cards never stack (Mott 2026-12-15): the database counts copies of a thing (n), and the tray gives every copy its own
   slot, keyed by a slot key (key) that stays with that copy while it is in the tray. */
(function(root){
  'use strict';
  var SRC=document.currentScript&&document.currentScript.src||'/inv.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDINV) return;
  var VER=(SRC.match(/[?&]v=([\w.-]+)/)||[0,'1'])[1], BASE=SRC.replace(/inv\.js.*$/,'');
  (function(){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=BASE+'inv.css?v='+VER; document.head.appendChild(l); })();

  var X=root.CDX, DEMO=/[?&]inv=demo\b/.test(location.search);
  var still=root.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var pacts=document.getElementById('pacts'), pstore=document.getElementById('pstore'); if(!pacts||!pstore) return;
  var GN=['Common','Uncommon','Rare','Epic','Legendary'], RC=['#9aa39a','#5fcf4a','#4aa3ff','#bf94ff','#ffc93a'];
  /* 32 x 32 pixel art: the boxes, the crate a send leaves in, and a picture for a hazard that was saved without one */
  var ART={"daily":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACQElEQVR4AexVzyulURh+59b8aKZmpjsLi2mahRozs5qmzHqQsmDjH7CxkJJiR2IhlNgId2EhSYlkISn5UURdEhbkV1FuEm6R3xs8x3d4z/nOcb97dbG4t57vfZ/3fd5znvud+o6PnvmXMJB4A4k38PLewIe3b67iCf2zo7wBbDxal00clbXtJMHrD+VSj6jrsAc3oRhAY31tiwZH5u8wG5yi/t5Oamutv6vxvim3zTR1TWELBS4DSvcJSMwGqjpriCNWrzEboM0O2h4qERioy6dYfy4DgaENGl0K32O4j1ZX5ikc3r2v3fSx4c+8fQQBLzNbB+dCyx+KgZOLy1dzoVMqyEqm9N/+W2Tm0o+UP+T3J91yp15eNkzFGVfU2rFH04sXSi/dMPP9yzvC2tjDaoA3IuWvfd+II5Le1vfZGhu7pwTwPrgXmGZ4jedWA8lJ7wngYvCi0h16CNDoM3qN960GuIjnC5OH1B0IGlFd0cylnvKoDchVG8b+iVSPohjFw2pAnjVfCzXJS9OCItUj10AADiA3wWoA5wbwIZ3znsx1DTgg+3q0GtCFkgd6iml8ucWI0NGMlHmOURvISZ2g/78K6evHVEKuw/POjtBqAOcGODoRwIG10Ax9+lwtvhPgOoTYecieQ13BagDnBvAJcOBvSqP4RiA3wTTDazy3GuCieOZGA8qNaLkNldvv5nZUuGHGdBPij7kM4LbCrSVxdrxPErIWKUo9ItdibWzK4TKAJoTxANbWYTSgix7DI81eAwAA//9jDx73AAAABklEQVQDAIscMl+PohhUAAAAAElFTkSuQmCC","dailyOpen":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACmUlEQVR4AbxWz0tUURg9CRWYlLSpsF2E5KKFZMuwoF39I0K0sK0g6CLQ2kT5Fm2CMKKIVhFIk0zhYpSYNkmaC6OhhJoozNSNch7zPb733Xvfe4POCGe+H/fc75z3rjxuB9rwd+TwoR3CJ5UyQFIrULp9DYTM1kYSA1xcL1/AXkEhCxFkn/OpJb3EgDSaidOPtmDxZXkVWei6tIB/W9sHRCcxwCYXZcFGK8TacrLq6PUKiP6eTuS+gdGxH7BY+vobRUEhiyt9x1F+0ocPtQ3/G6CrW1dPx8JZT+JbK32qQ0PEKCgYHTkJvmG+aT0jdQSTM9+wsraRCS0kuYhIpJgWycoTAz7S6q9NWJRnh2CBU4MoBI+IY0ALWiHWnhmFWl1nJ1NnL5tSBng+/CchytUI6D6/fxBFE1MGuEYTjO2CYyARPtgL7CeSwemkI122v3IM8HvAb3YlGgMxMbUIAesiED6j8DmTs+0jOgZI4Lf81ZsqiIXKHF4+f4yHUxNxzV4efHvuTc9xtAOvAYfVwkbQgHwRtbb08qJvj+7pPGjgzIlOEJrM+sbwd2SBHLvH9vR60IAm6fzj+z94GlW8GB+5r6mF8qYNyNQ7by/GqY1xs4mfoAE5Zz2LPamHL1fi1EbNIYE1wdyHoAGeG6E32VqvSW45rAlZtzFowBKljp7dxOziAy9qf+eFVjg2beD6wDsMnhtCz9EBMLcorNwgBg3w3IgGLw6sieXaPI51jwdvTjG58UM+0SidEDTAcyP0DtZEf+/d+BvB3AffHt3TedCAJrUy9xrglVounKWZF1j6XEW9vpa6+Sbr5kYc9z17eNXzPYhjgDciXskE/9d/QiC9vCh8Rs3lbGvCMUACia0AZ1t4DVjSXuq8vbsAAAD//6UAvXwAAAAGSURBVAMAo3IHbluCuyMAAAAASUVORK5CYII=","streak":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACLklEQVR4AexVTShEURQ+LCiEjZQkS1nIwoaFjUjWwgoLCzbIRlEWimSh2LCelawlJaVJ2ViImpSFWfiN8tNQM5vhu825nXffvfPmp4nFTH3vnPOdc+75urfmlNIf/4oCijdQvIH/dwOV5WXJQsL82/HcAAbHnkPkwVGYYgwz54q5HtaowQwpwiNAJaIhujuc06DDE3qeXab98XnNybzNd/Xsr02Q+fMLMCsKHOcsoLF/gyRy1ZmzABJPZbvaTAX5BCwuHNF26EVjcWeXtqIPdPb+oTnkMaBl7BVGARzD1XN2GVe18uMR8BVPlGwel9DKai9NjdYprEyO0HRzA3XW1qiYeQid6UkqUTiYeVhbT2dbOeFszHAKkIkgH4Mkgupdec8NyKKLi08CbBx4oHH4ngD4ErYeyUnfKaC9vZoAWYxYgnOSg888LGIAvg1OAbZiyVX33dDn27cCfJnLxs9YQPf5AWEQwxzCPKyZSxc7BfCbcnO4Y4CeHl8CEV6v5xZlzXMUKT5OAXg3QNRSxVWXDH0+8mYPYsBXnCKcAlJ5n8EQH5kHkbUAzIre3pENyGULpwDb24GLVO3pGYnTfgKYQA41HMMiBuDb4BSAdwNkE+JI5JpaY0MKiAGOkUNs9piczDsFyCLpDzYtydDjp8t5CkVgFYBFE7TZOG+ztm2IhSXmatcnANsKW0vjK0KbjN9Nqfl0PtfDijqcrSenHJ8A8CgsBHC2CasAsyifOKj3BwAA///dDd2FAAAABklEQVQDAMgtEl+2LkSCAAAAAElFTkSuQmCC","streakOpen":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACrklEQVR4AbxWPWhTURT+WtCCDaWDIkIRHURxkA51cSiCIOIsuqmDi5MiiGBBQQiIuNTFrsalOBcpiCBB6GCHoBAiDs0Qf0oFtaRCurTve+Rczr3v3JekbRLycc75zrn3+/JueNxhDOAzOrJ/i7CkPAMc6geaqyUQsrc24gyw2SxPYddoi1FQIIJpnWhQSzhnQIie4sg4EKJeAnJQmF7GRmtzSHScAZJsSiMTQyHWmaE4MfPwHYg7F7YwmvwnZNIZEIKxsVJHBrUKGl2CQiFuXz+E4uOzmH0/ZD8Buqq9OpgK00QveFlag4aIUVAwcfwY+IT5pPXe7gmwcerGb1Qq67nQQpKLiESKaZG83BmwhpY+txCiOHcfIXDkPLqCIZIxoAVDIdbGHl1RhRPPvbOXRZ4BHgP/JERx/jUwfmbvIIpB9AywRxOMg0LGgBPedxLYS7iN/WTYLwdfZQzwfcB3NlpfkeJTCxAI1ynKPGN7lnty7/AnZgykA8m7vLF4DwQWP2D17hMs3HyQ1uQ6wVqz8PQWrI9twJrsExc1IG9ErSucxIlr30FILdFaozmdRw1MTo6B0MOsNaSnOebCM7ImmFuIGrCGNTd28RvW//xPwVz3esm7NjC9/BYUEoQiwjOGvbw6aiA8z/LUZfz6udYR5WeHPb1wH6+ZFFEDPDcimXHfA1/OudxK2A/XsCaseXJRA2xaoIjF75Tr2QCF6isNWGCvV0QNWGdHrlp44zQ2P14CIQR7nJGakTXB3ELUAM+N0ItYV6s1nG5eTcGakJo91uGakNP9qAE9pPMrRx/p0svzet6gKkwDvFLLhXNmbh4v6j+w9Pefd/OVvhWtNbzqKV2XZgzwRsQrmcNGFbOC5E7v+Lxc5hnVHPd2yu0kY4A8B/sB7h3CNBAO7abutHYbAAD//5biCYUAAAAGSURBVAMADiatX4oAqM4AAAAASUVORK5CYII=","crBack":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAk0lEQVR4AeyVOwqAMBBEVwsFbb2B97+WYCMq+ImGKNtmF2yyKDLCFIZh83gkJKeXPwDAAAyoBuqyuCyi3XgBwBu3TUUW4dkxhADgwnp4GhaXNN248mgRFUC0DBcA8E0D/bzTtJ1J43xQT5IwsLgjC5STRXh2TCEAuMBFi/DsOCpAXLL8BwAMwAAMwAAM/N/A00t6AwAA//8hZ8COAAAABklEQVQDAKut+kESIENoAAAAAElFTkSuQmCC","crFront":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABQ0lEQVR4AexVvWqCQRDcpEggeYA8QF4n75QygZQpkiJFipAqhFRBEC0tRMRK8K+wsBD0q/xvlFUGhu/2PEEOLU4YZneYvW9ur/BSTvxLAdIG0gbSBtIG0gbMDdxeX61jwPrfcwLoh8vPDwI8Pn0KAC3E8CuzV8/Oh3ACqKHb6ct/qbFFrVqRv58v+Xh72fbQ97E18/pd0aMdmAEcV0TBG6A3nImCv639IbBmWOPaG+D+7kYUbNb+EFgzrHHtDcCmmPX5BsBb8+2hhdiaYY1r7wbw1myGFmJrhjWuvQHYFLM+3wB4Z749tBBbM6xx7d0A3pnN0EJszbDGtTcAm2LWZoD3Qk/KzWyH4q+0Ww3JsuGuh76PjZn+eGHewwkwXa4u6oOZAPPJSABoIYZfmb16dj6FE0ANaowBPTsPM0DedEwfmt0AAAD//78gZjsAAAAGSURBVAMAVZ2kUB56l0QAAAAASUVORK5CYII=","crLid":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABDUlEQVR4AexVuwrCQBBcLRT0A/wAf8d/slSwtNDCwkKsRKxEEC0tRMRK8FWksAhoKo2PRtlik73cJakSQTYw7GZ2jp0MhMvCjx8xIAlIAloCxXzukySCf71iABfP6xXgqNa6QOB8VE96rEEd7uAmFAM4OB4sGM82HlbLBYwGPei0Gh7H56Y+7Eyzv8AVCjQDyjSFF6OBk+0CgXsgLq6GneE89UYD5VIBCCTESlxcRS2Ba4nj1WiAC5LuNQPtyQnmW8fHdAj73QYcx/Y5Pjf1IWes61P7HsXA/fXOrM8ucDxuFyBwPqonPdagDndwF4oBHKAgSeAODs0AH6bRiwFJQBKQBCQBSeD/E4i7Ub8AAAD//5mtgyQAAAAGSURBVAMAtq1wUBuPnBkAAAAASUVORK5CYII=","banana":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABvElEQVR4AeyVMUvDQBTHnxnqYL9Dp04Ogri46Or3cNVF/BgiqDg6OSi4CUoRBHVSLMUKulSHLIq4OKSgDmr+hy+85JLcxdzh0sI/d7177/9+eb0mAf3zZwQw6oDWgYnxxreU7zOaAkDh/t4SSWHNJ0QKAIUe72+pc3iitLl9gCWv0gCy1aK3K/LZBQ1gY79Hx90npYeXoeLxCZECGH58jp0PIjq6Pk2kCDxeUgAe6xRaGwHC3VmV7OtnyAd4jU//r1oLK8QQisTxJbD2i4F8dMEKQHWhs27NWiXQCiAxRBcGq06fCxoA/orN9hrR81lKralpCtGFeD26mHEGoQEkd2uYMETdp2QugOrCXFdDUF3o95J1QEB1IHIBkgqWE4YASJny7AoBTF0IRSdgDAiTAIdYqUIABDEEiklhD5JrNvO7rUAdXglSCoAiPjTfbioQeBsB0IXJ5S/EOhG6II2MAAh2CYGbwSsfnvC2AkAgEpDMurx5pyriPPhA8ISsARCMRNbiToMgrBcJ+yzOy8ZWApDJbMgFMPI+5hDHYOS97PhnADaCOQtFIf7OMWVjbQBpXqUw5zkFYFM5muY/AAAA//9RwOVCAAAABklEQVQDAOknR1D0RL2PAAAAAElFTkSuQmCC","bees":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAClUlEQVR4AcSVv0odURDGJykMwVuE/HmFNEkZSIqQPunSWKRLUucdfICUqQIJFmKhzyCIIFxBREEUBEERsVDR4vq3UPd3vLPMnp3de3ZVFL+dOXO+mflm773nPJYH/rtzAcNPhq5A6lx3KoDGvbNz6e4cCn4MT1StAC3gJcYxuDRfOTgJW/+768IaIIg1nLBpHpUCIGsyfgxTI3dpvrq9JwFrGzK5tBWg65xoHFcAzWhOQbioZw3qpnk7vC6rWeOJsQkZ/TgtIy/+ysjFN/nx4bX8/v5Zjs8vHlHPwhUAgeZBORNlReumCYKP5kmT0a/PZW78T/B5vPqyKb3Zd7guKgU0nmZvSkShrXZngre1vBis9ygJaDoN/Kedl+Xa/ea6AQeurtWWBIQNnQQbAtmjXzCehs/1tLcvwr4io/Ov3O7SmcCBS9yiIACFKLWE4FM4ODcPOHBvVhK+XJ1PC0JDQBxLY/yf/4YCBz9GQQAKUdpmGnLf/LoUQA0sjfHZixvruiCAIOS205DrgbpVKAmASBEmAEyATZmG3KZwBVAEER7Yawv7vdEaBQEeQYnWwgM2NsiH38sOK6zl5gLY8AiWjB94DW888nibnWfvS7+GXIAl0ISkGMS5Dzim2Uu9I8iDTw+sRS6AIATIdW+C5ql3BDUH1SsIIAER3qtiDzS9IwbVKwmgCUlYC52EWNMbz6tHHeAKYMMFd4NCCf1jmqNXQ01skgCm5/wvFe431zgcuLpOsUkCeIWciG3uiEEikgRQBBFt7wjyq1ArIH6diOBeALwR7G3viEoBNPfOA0R48Cakhhe3sUoBNKk7D2wRz6e5N0DMrRQAERHYNiA3ZYBaAW0a2xxE2LXn36sAr2Ecu3cBccN4fQ0AAP//MW8YhgAAAAZJREFUAwB3Rk9fuKgdlgAAAABJRU5ErkJggg==","fog":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACQ0lEQVR4AeyVPUtDMRSGo4OCbioIpYM6OOnk6uDo4Oyk0NXNzdE/4O4fcHRzcRQUB8HJTkK1QymIH+BgQRftE3rCaW5yb+4F6VLxaZKTk/O+yU1vJ82I/8YGxidQ+gRmp6d+Q1S9y0kGtODrZ88Izac3I+icMmYKDVBYBGljxcXI5c2jYU0sz4/nGqBQnqhfrNP9sKEyJqIGisRf3ntWLPaRaiJqIFaYeJE4Oc/tLk0hQQOx3SMMoapy/Hru9Oyq8D5kDCBOEYR8iIfwxVN3T60hA4hz6YDJGIvzMwYQBp3ni/PtoC7oPOk7AySkCt8/dAxsrNeNQEFfvNVqE7bvitildAZspvrQO6QPiIKk0RdC4o39HUm1bciENRDaPc/frup/iEi/m/lHGPSE7Fxi+jH5JqwBEhHUEKvX5mgyICjoSYSB2NHhLk0G1ulvhzOQyRwEMMEizWDKNYgCAYSBzfDYgHiMXAMcHSwv1YwghRAUiCEKCAPr5NHJRWUT5Gqsga/vn4m1lQXDIo1OpK8LcME0iIKsJ1/AyPnFnQwNxmVgDciAFpEYzAvXt00Tomgt4ifHDcOmqeUMENjeXCX2r2hxhJwBBqNgyACncLC3ZaqiN8BRC7oeGjrPGeBlBHoy1qdICC3EUQs6169pDSDMGyoV8v1CjLWQ7jMXwxogmQuYCvkUxEhVWA/WAB2KhmAuBMKpJxbKYz11nQEGPiTxe+5DHLOpJxbKYz16uQZI4g3pQ5zFtFVhPeQaICEkQDyVorw/AAAA///8GR/7AAAABklEQVQDAMGDsV+d6pRIAAAAAElFTkSuQmCC","spikes":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABXElEQVR4AeyWu4oCMRSGz26xCu4j7INste1Wa7/sI2whPora2FgIlhYiItiICF6wshDxAcRaQUEtvPyBhBiTmHiZsRjhd05OzuWbMxnxlUL+RADRBK6aQCL2tr/X2fUGQPPlekO4+kLocrwB0PQ9HqPVZvsC21WJ49R04EYAJKjF4SuUW5T8SxsngBg1j6914FoAFNHR8kKmqykPfhO4FgANdLTwX5Jv3hmAjdbW/Nq8MwBbE5e9VLvvEiZi7g6Q+foUxV0MI4B6J3zELkV9YowAvfnCWsf2KsqJKriadwIgBw+S39b33aeJHKvaJwDqZhDrCOB5JiAfQPnZ81OL33LZD/vWPdR4ngmAJgyxCWD8jVqTPuI7of/fH+J6xB6/WQaAxXg0oWqlHohy2TxaMgkAtgrhKwIQEyiWStTpdwPRdDYVD5sB4C/2cNSlIIWeoGAAMOB4hEw10RM6AAAA//8iU3kRAAAABklEQVQDAPm8pVA5UyxvAAAAAElFTkSuQmCC","bomb":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACUUlEQVR4AbSWPUtdQRCGNyGYItYWBvIHUqRICATBKlUSAgkJiD/AHyGKhYWNYGMtYiUIVmIhgiB+oGghqI2gclXED6yuiDbKc7hzGNbdc2bPvQqPM7s7M++75x7xvnYv8PPubdujHuuv9VnLDSBWX/7iiMLlcHu21sKSt9QAggxu795ymBA6Buvu9v7hFWc+LTGAMMwOdjvIRb6u5inn+UIlTRtgMKLwd3jZAXmmsdmVBX7FPoamDIg4osBjBnI+BoG92MfQlAFuJiCic1mvd7VlL6CspUZiJQPcHHjU3FaG+RHRb6sP0ReQ+mQDCO8eXTpgABHYZ+2DCX9Pr5MN0Lyxve8mpmbdypveLPYPjLBdiSQDsVtWUm40mQwgDEMjkw7Gx0bd0sJczsnxgfv5py972ahrzDaFUgMMRBRk4u9f/xx0dnQ6gTNMfPr8PTPC2kKhARG3DNI1KSaiBkLi/3t+aJ3C3GoiasCfjvjM9Hy+vbW5lueSnNYOJTXHoIHQ7fnTk6khcTnT8f2Hj6XvQ9CAHiJ57eA4S2PiVW7PwKgBhELQZOH66txS5qIGTN2NIv/2VnHamzbgizM0hcoGEAZfLOX29CYbQBRo9vHFb24u/JJn66gBREI8m9DYqCJOa9AA/8N3thc5NxETv6tfF34ZYXjQAAcWEAZda3nsuj5qIPYUEBT0IHItbrk9PVEDHIoJESSy74MwyL5VnPpCAxRg4qy254C1BlGQPYSBHtkri6UGGMBAwIQGMQ01QI8VkwEZxvAipC4lJhlIGSy1ZfEJAAD//6bu+UgAAAAGSURBVAMAxqmOUP2GWGoAAAAASUVORK5CYII=","anvil":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABbUlEQVR4AeyUO0oEURBFSwNHGGNzQTRxEa7AyMzQFegO3IW7kAG3YGAgJiL4AQUzYwXHROcE1dQMr169/s0kPXCp7np1b51pml6Xlr/xaOOvTUQRgLeE/tfPVKgpCK9vZ0MAQnJLbJi9LvWFADa0j+sBYHgC4RP4nv6ubW2OhLr4EtJrcmZzQgCGWURNqemZZs0BjGdftWVIl1MrABY/vH3KMsQulqMKgJtVaACongBv88HOtqDbu0fpU2J+FQA9INDp8aGo6LeVZmllh2bOAWiTAZWa9Ky0qo+qWVptRhLADmDS+8nVREqk83iR3qdqCICJEP7J7t6+lIhZPHgjFQFEIW3OiwD4cp1fXLbZ43pDgCbLgcXnbjUHWQBCjk7O5PX5qbbw4Te7kpcuAGZCkq7CJn5ycuMuQM5U5yyC6B0ggs0CfLy/SBfKQWQBcsauzlwAvmT3N9fShcjygF0ADBi7EFmesgCeqU4/mv0HAAD//4PuAs0AAAAGSURBVAMA8K7mUICtCD0AAAAASUVORK5CYII=","freeze":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB5klEQVR4AdSUPUpDQRSFRwUt1N7eRbgAa3vXYOlmxNLObaRWwSxAUBBMb1JEEeULOc87f5mZZ2JI4OT+n3vmzUu23Zo/my1gf2/3G/zlIfZ+Aix+m0wdwO8ropcAFrJYS/HJKW6xzQJYxMJwCTlqYb4UNwlgAYtKpC31JgElYsQhstRn69UCIGYBw4c7fKdBD73papytEgAhxIyz/P0LLw96mcl3/FaKAiCCUCOl5epjhlnFOVsUwOBg9OkAfg3oBTW9VQJEBKmgnKzyWOVqbJMAS8gicHb92PR0LAd+JIB7AxTBZPqxdX58gJvF4HnsQjDDbHZoXvAEsJiXB+DPe1ZqPAF20zJFcBhg+eVHArhX4fZp7HKDIihZ5jkMwA/7OwEUWRg2pHJhTy6Gk8Wq45NTjO0EEPTF3fDFhYAL8XqasuSsCE9A+CYrhoy3GluD+8uTmrZZjydglvnnr5UK0BMMrT2jJyC8R+Kr0yNX84diSVv8TgBLWu6utAQ+xHMIC3LUNN8JUKKPHQ0fnEULRyTAEuGLDNU1v4TXm4umK4sEaOGyLIewCHk9AZySE1iQC4dqY2YtFz45O+8JoECDBTmBPNdgwYsLsUCP+rHEFuQsIgG2mPItWcpPzSzKNQtYRJaqlXI/AAAA//8hRXBgAAAABklEQVQDAN2CilAq6uTxAAAAAElFTkSuQmCC","storm":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACn0lEQVR4AdSUP4xNQRTGjy0ovEIpEtlqG1oiGoVoFRKVZhsKCSpR6ahE408nClEqJISC2KAU/1biJTyKFwkS7SpWgfmN+10zs3Nn7ntkN/vyvntmzvnO+b575707Y2v8WZ8GNm/a+CuHaR7mRE9AoveeDE04f/m2CapPYqS3AYZLtEsAI/MnLhhcoYurfC8DDENcTV1x9H7kS5jADKAX+ELmUjRAI8j0+dSrxXc+li6YwFDXnKwByIC7FkIRhEGY090rt/DwvpY+dplYYSAU9p3uglgIl4q+qfin8Z+jiEhukzMRGZC44/b+1sTTejo4MpAWS3sGg5AT3vnXz+Ow5NfU9x885v8lPuEurYHc3euxO54hFoJcCIZrj/iR+eO+R7mu2BqAIEFFcjUgDMRDnDVmiULIUY4YGSBRAkNSiI8wYL977wFCC3q0EUf7qgHuBNCwfXbOAGuBgYA9woC1kIoPXzyw78s/NqjeGiB59tQhf278hwUGpFAzceu2WRNSHns4AjytFVsDSqx2jAzwFG5cPbOqHiIDKGNi4e4141z74s7Noxaiq4+5zEdHWGGAAiR+LH3w7NE5WloMtuyxofuh5cDcltgssgaoQa4BXgjESz0hV+tOAyLwhtQ6jOSXRqfNvt36i5DQrOE1y2woGqD58PXl6N3NFPJenE2DwdxFv6LmF+7COtfvSu23aADW6zcfCVVgSEBYDbX+ogHO88OlHdGbi+FLT3eZfXmcBU+CPgwQ037yIYoGIDKECBBnP9j33ATyAjnq2hPTPbkQVQMiI67z1FD/JBpCTrwpFUNvA0xJz3O8+NLAtOLM7G2Au86d586TP6PfCEMnQW8DDMUEkeN4e2XG/lWcWRMZoAFg5H+IM2sqAzRiglhDrf4bAAD//+WMLjkAAAAGSURBVAMAbts4XwAMwREAAAAASUVORK5CYII=","lightsout":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABhUlEQVR4AeyWvUoDURCFJykioljZaaGN7yBaBbQQLHwH01pYRksFW20s7PYFLKIiBtOFWFtY2BhhLSSCIFHcNMonblgWnN37gyGQhcPd3J2Z883sTUhRBnw5A0yMlb6QbR9OABjvHZ1Keb0i3NtAOAG8R73C7taGlFfWrCGcAOjYFcIZgNHzGhr1C2nUTgQgwPLKCcDVHEhrAB/m1gB/mbNPURNZTYD3nD79mLeWSsZfRysAOkxDsLfY7P3fIaTj8clp2a9W+qcfKEBMZD0BExMtdrgAGHusdFfxPmv6mfY59wQo3P2MJKnOy5Og5B73xGqmyWe5AUh6e/2Q+7tHVVfnTUJzywiAqu2HkMWbjAG8Of8WMgaYm58Vn1MwBgAcCFYfsgLwYRzXGAGMJpA5AX5WUXxo8q7koKx4FYAC3edAYk0Va7Iwc6NqdTnsx5NHDQ1CBfhJbAcSXm5b6exgU7KuTICdal2Og46VWrdRlr+oAPzFOrwuiIuooVGoACRSwEXU0PQNAAD//xY9NvUAAAAGSURBVAMA74ROUNvTuiMAAAAASUVORK5CYII=","dizzy":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAC6klEQVR4AezWsWpVQRDG8fUWplCws/cJbCQgUQtfxEqsfRJrsfJFLBQRxNJCX8HaFEmT8Fv4DnP27slNqjQR/s7MN7Mzs3tDcnftlv/dLTB9gQdH9y8OfTJqoI4F/6bsLaDR/6/PGlubiUFjP7z91zD6ydP5lZm2WkCB4e34e2PFGrCGgU/bQl4d+Knj157RVwucnp3fe/jqV2s/TxorTmG19PefHjeMfq2Ln+HjxeRXCxA0rMMdphsGefGMWW00PWcXWxZQCI0zROwpEZ2GL5/PGqovRq11FjRLpLcYfYHahC8Ryw80AxBty6odc+Nw+b4Ap+KwreHZYShS9/rNUYOYrbx7/q1Bzlnw9WUrfQGbpQG/Fox+6ugWDOKrSN24RF8gYoaztoamubnhcjQN2SCG+OOPlw1eAbQtdoYbAL7C2AyjBbkMomVJfpidU4cx118gB9kMMIRPq9QbaSjHgp9zBnkF8CE/9txJeFrwFR3iz++//ZeQOguBH7IEHYaCDn5q+wsYDCLrNuDTZmg86s6M2qG4L6DIVkFziOUqnjSxmvgzqxYuAguCn/q+gEF+CJFErGIfj3iWpxvCel7WENaC0B/y4MujL8CpaAhaLRZbQq5C15i9KX2B3NJN+dDI9uDLsbAE+AaDj3p7sUX1gxz4cugLcIhwY9BGLIHolnj64lEPNUYPhv/0g/6o6WUBoiJNIbY9vAJoGlgCYhhM56uDc6B5IegvrqwWqAl+mvJDmshZAnLR+UFN/C27t8Dxk5P+V87hNHUTaOJ2kGMr8urAV6OPFwKfXlkWUOw7W/3a5KOAA7PD9JHUOQd9o4214mUBRb6x5GuTZEUjsdtBPVuRTx0/0FyOjRa7LEDQ1BIsfL6Qcxvw5dKMD7o8+M6Bb3h9WVpYLUBMs/g1psFwg8CnjTgXXCovS6u1ewvUZHyH3Ab86NXS5cEfc5YYdTXXWkChw4hvEKJFrzEtbOnXXiCNYjVE4i17SL8EAAD//x/r54MAAAAGSURBVAMAssCyX72R+2AAAAAASUVORK5CYII=","quake":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACjklEQVR4AdSWP2sUYRDGJwpaeI2gFhJIbWknBvwU1haWdnY2ImJjIQonEUELlVRWKkGIhWDhYaFgETRFEBKChQGrGFCIcX8vO5vZudnbd9dASLjn5p1/zzw32dvbQ7LPfwdXwLGjR3YU/7PEXhtg8OLCW1Hg9xXRSwDDviwty6sXr+X+8CHuGBDlMVZUBHoLeDo/L+8/jGT9+3pBU38xeNFsSM/E65UivQT8+v1n6vPSSBT4nlg3xJZA06YaBaDWwg9gqMLnuvihAAbr2tQS60KcWxsKoNmusGl91DVBrxGuExBdK/Q2CiDZB2yKf41eH9YS95yNAuwnUPWQewLrk793+4FgGeZha/UcCqDRKudMg5JzjkDf1WtXBBvlo1gogEJIPHLI6aE/F40CIgJPzqotop62WLYAO0jPmxvPBNivquawbcPJhwJo9tAhWIYCCCzIWXgOfFvPuRJAUmFJ9ExxhMHJS1E4xbTXWp2RCoq3JICgLSrik19fhyKKopKbVi74JgFmFq27P0a5BNTRuFdIG+hK9mh0eWILN7GJBSaZLcCTDi58lK13y/Lj1kBWVr7VMHvuvFAPfE591VAJ0ARNQH0sPqScFUqAvTEz/lREPeCHCFAXIQngBjP3+E7K0wRoUuCnpHnjkxu38UgvgEuLmMVM/CSAgwdNCp878fKuzA23Kpy6vimra2sTAYfWcFbUBGhBm9Vm7M2Nv5hWTJ+eDp8fawJaWcqCT2cvlqduBhG+o5cASJ783BYwc3gHN306nhtykBrKt0oAF8XCm+cSISI9fma2pBBREVWgPPAcEYFZZcnunZAAiQgRCbHV7SlR4HtEXMSYpag2oIHI0tQHEZePZQnwTV38ttp/AAAA//91X1d8AAAABklEQVQDAEVR0V8UIT/dAAAAAElFTkSuQmCC","tornado":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAADR0lEQVR4AcSWv49MURTHjy0o/AMika2GClEotBuazYooKDRbCIlEJEJQbKkQJQohCo2CQsTaIEyiWYVg/cgkDMVEiIaOoLH7uTvfl3Pvu++9mdliN/t5595z77nf8+49c2fGbJX/GhNYv27t/5XQ9H7ZBLzgg2cdq+P8pbuWY/r4RQO/Vi6ZUgIEeMFcEL7Xbz4Y0E7pfuwWLpKAib1HjLWLgX4jSoAJvA0L5+jHBLNj+5Zg/QNh8D7aX3rLCeWSiBJgskAgJU0KMY9isYgK+vD9Ww8TESXw6++/NTMn9huL3r4zayn4PdFKSx0JYpe64R9R0Xn52NAIA/1HlAA+Jty8csYEi4mDB6YsR2tzy2Biz6SJTeMtQxhRwdpoeEoJMMhEoH3q9EkT9FM4ltTHLuHbuWt3+CRQhPRzZBNgYlNBIgzM9UhcPu1ergCZU5kAg4OAoEcxElaf41Db22wCvD1HoIL0AmnbLyZRrPwIA3XAmvLLlhJA/NrhreHSIEDFiE0LkMLzIORp379uCANrSdTbUgJMPHrjXfRx0c3oA9PzZ2coOkAQWEv4WN8uJcAgQVh2g5uRNoKCvi4p2ohjBQWndpPNJpAGISxBLH1dUl6cs4c0vq5fmwA7oUKUIDYnKmFqgLMn1guzm8L7axNgIgtRgICIh6LkktLth7DOnliBcPvClAn6GmtMgIkkAQgAosCYh3rh1vMCGv/U7dnc0wW7fGtermCjBAgUYTTz4BOBmzoQ9EFHQxGyDj5x9eFna3d+Wu/HH7mCLRIg4NFs2wT9MCN55EQRBqZyRFgPu/fq628T9DVeJIDj7LkZE/RTCFRRIgjMQVRUFSGxghhRJMDgwvt5E/Q1SZZd4QgoPtAtqK9e6iNXhIrP2SIBBhEV9D0Sl4+joK1d2LBxnG50gwZHwyNKoGFu+BGKMCAMxLD9bD3tOniJdHzgBNgZf/6IwovnT4pfPsxJBdRHfPLetvAlJx924ASYjAAXEnDe3AWHpo+FbzzGmFMF43P73paOaKwqoMrPQoxRjBwF7arLhzGPYr1v6AQUjDg1AByF/MPakRLgTagHhKkBjgPfsOLMHykBAhFEeNjPPbGekRNgEZIA2lU0+RcBAAD//2k3f30AAAAGSURBVAMAKH8sbh9y5CMAAAAASUVORK5CYII=","lava":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACKUlEQVR4AexWPSyDURS9DCRIbBKzGJgtDBKT3WQ2IWGyGoTRJPEzm8RgFIkBDRODBU20BIO0lXSpRjug54t787zvvr73VdTii+O9d+65557o56Wt9MfPf4CG/gKd7W0fgO/Tgwaop0scAIalwjaVUkOEvcsctRBdogBsSjdrRAPzlF/uqhuivDVL5ZO0K2PEJwoQddSGwxTm2YNqRGm/XivVlp7FEgHYaxpwiQLAqGv0gjAYGD6rEjgYaUAN0GrMJQqAJhhiMIA9uJ9AAuDzDQUPDNVrOvaIAkCwuzJPPkRvNf4DLPj6tDpmIkQUAJsQ4MXTENLr0kiAdOaefNjKjsV8wPn6tDobSQAmmr1KgMxjjkJgB5zuOwrqs73ZRwIw4VsXjgZjktWx6xgXSkiAu1yRQuAaBh7weUAzU7mUfBLgYLNbSG2zN/lMgFYzOVuDswlTi70EwMEUPhWKxACPeiigZ/h6vgUwxedzb8Qw+Ub3HdMbaqszgKr+Il1mKB+3TJENqj24wGpL7Kc1xgQQppk2zLZgjc3jLAH2UyNUT0iOR7vlXBxuTcC0kgAmyUF4NWv2HheRzfnOh/3jIpEArtTg7dTcze+CfcuFnNlDAjCRZDXfhSR9plYC+FJrVzAb+W4/rc69EkAT2Rw32SsuHZsLPUuAkIaJnV5aXyur4FszdOV5UQB8uTy9uqUQLBXeScND/oWSADMRIgqADYhmAjMBCYDDb8Dn+QkAAP//62u2WwAAAAZJREFUAwA6ICRuSluYsgAAAABJRU5ErkJggg==","piano":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABuUlEQVR4AeyXr04DQRDGBwQlKYIAiqCQPAYSCQ+C4TF4CQQGj0HgIAgSUAgQlBQEgQTStKWtOfq7ZMnc3u3en72SEyX5MrM7833z7R65tosS+NduLUUhErkGfAOo9UdjIbpM+GpwvAYg5w1AxIUifK8Bl3Cd+3MDQTcwGE8WVpZbQqz6WIIMMDRkOHyvAcTLnLA9fSdoFOF7DeAQEaKGHqLz7a090aCmeVm51wACWdBDdG4PMDWjYddZpwyYZqIRsCPEMjB8NG1ewgANa6s7f9doN5ddf/c7ooE2M7ROwoApaJLZs6PuceU2J2udMjD4+RSNt49byYLuKZPbJlIG7IZZr5tnYDjqySxh32jzbmA06ckskXsDURQJ2FjfjGOdOVq5BmjofQ0JQgQsiCAkf3x4gZ5A8/4HLs6v5Ob6Tk5PzuJYZ955fk2cnkXiBvjo3T/YFXB0eCyA3AXqwFVnnzogB8xgsEHCAJumgff7U/eSrfgrF/saFKr0wNNIGdDF/8iDDHTf7+N3RojRygZ4HNPPdn6WxY+oqgmngSKnwwTwDc/TyTSAaB2nK6KTaYATQQbkIUADuDR+AQAA//9gr6nrAAAABklEQVQDAG0daF89INlZAAAAAElFTkSuQmCC","gravity":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB80lEQVR4AdSTMUsDQRCFRwst/EUWNv4RKxHs7PwJdoKCaCkIYicigo2NGsU0CkESbBMLKxUsYqN8IQO7ezN7d8mBGHjMzuy8fW9nL7Pyx7//bWBhfu4HTDPEiSeA8NXhUADrSU1MZABBhFWUNTXN68TaBhBCMBWhxl5aL8trGUAAIe9Q9ujx9q16ZQMcvL36Jk83HxHSQ+uaqGRAxVMxL69jotRAmTgTsYxUNZE1UCauwtOYcA1UFZ/WhGkA8bXFa+l2erVwsv+gfqKYew7TwNfwe+bgbkksRCcbyfLKvFjgTKNdTAM0QkhBvQpSHrnHcw14hKbrpgG+AU/oZdCWHDyeVy8YQHx7a0+IHqnJesEA77WxuS7EJoU4y7pUwYA2EQHEJsBZ1mQjAzRdnl9JCGpNGGCi1mQjAwg9d7pydnoxwu7OPqUIg8+25BA1jxMuAcZpFAoGot0GEoRzEy0YODw6ktv71gj9134DFkR0qtZEIwO802OnJSGoqQvWvfdjyYEe7deol7IuFBmAwAEhqIUI96x12MuaHu9C7BcMUFTwfgqtVY3KIyoHM7rW6BqAeBn8JcmVVBbpDbm6pp5yXQM05j4e9nNQbu4vDT9rIPfxQM5BuWX/KNcA75X7eHLiKVfPoZ7yXAM0QlCQ14HywmjxfwEAAP//GB4DNwAAAAZJREFUAwCXU/FQnsOjkgAAAABJRU5ErkJggg==","meteor":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACWUlEQVR4AcSVTStuURTHF4N7616TO7lmBqIUQykSMfcVJN/BwMAA38DI2IAvIGQgRAkjL/XkNYy8lAnKk9Bv13raZ9v7nH3OUZ7622evvdb6//Z6jp56+eFPDeDv718fP8FiADB/2uwUVpUPhjNfvEzMAGgDIFSYqTjnmTNW9t8lA/D8Wq1r6NtP9MRMpabkkJtILLkxAFk9FIQVGFVWXcy5AaDh3XRDTL4AoaIuqiglyQAw1v8TT8KIXzYqovLV6Rkr0GUhDABGQLBm6U9/myDNKwtRA9CGsasPosg0vgDYjRlzGpCdyyRQXogEAF8D70GaqXtmQ3CWFyIBQIMiCkHETOMLAFPgP0JBsr4GzVuvGxXV7PmATI0MGQGBJPCpD8Sjw0ubPYJCBYAMD3aZ3xlfjhcgdgppxq5ZCMILQLFCnK9UBR2OHxCuKY+5FvkgggAUAdG9XeXRyIUwQedP5ewyETm7vk3s3U0qAMk+CPv2YzPzgmYWlmVxbYeSoC5uH6W3vTXxPmQC+LrZt+zvaBbU3PhPWpoaE+lZtyc5CsCdAoVAIExVxPMqCoCmCrFy8sY2Vdwc2UmM397rczQABUBM3r/zGJRrTKJtfnP/SKimXABa5ZqwV5GzcXQhyDYm7poTyw3AFObWdkUNWWlki5cS+V7Mq7sHoYfm5wbQwrSVm6tW9yrCzZGvphAAN2AKdkM1ZLXjtrF7e/IKAVCoEBgiYq6yzMkvDEAxEFvHp4LYI0xV7Lk1Ipe9q1IANKMxAgJhZoszRK5PpQG0KSY+6Xlo/TaAkEFW/BMAAP//mgOmCQAAAAZJREFUAwBqMJNQ95URtAAAAABJRU5ErkJggg==","blackhole":"iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACX0lEQVR4AdSVv0ocURTGjyHo4m4gWFjlAULeIAQS8CVSpgqEdGnSpQhJZRMQEgKpki5vYBVIEdJY2SiCPoCLCrouuvhvfhfPeObOmeuM4yqKvz33nnvO+b69jrv35JZ/7r6B7tTkaZtLbHUDiA8ODoV4VROtDOwfjiZ6nSkh1jHQdW6rZMArSg1vIv7nZ/m2CgYQ94qsAWpS2Fq7xujcq/JtFQxUFekghGcePhHL8WlHLNRofRyZH+cKBjj0isgzGGHWKbL+Rg9lyYA3vK649jYxkTSAMFS98/7OhmqGeDDaDZEXNUE/+ypcAzTBoP9LwGuOxb2azU89AWaBV1MwQBEgCl4DwhCf2Xcfn2ECmA32PDfAAaKQFzx4KZKBoJKfmUWV+PSbbwJaion/zyYLD2kwoOJaGGImHOIlL1Xitm36xeOwXV8chWhNBAMhu7IgopDY+y2isHeoIx5mZr1qIlsWfi8MmPTw+1uxbH2+Lx778zOSIsz4uyrDc1Rice1Il+IasG75G7ZBlfT6rThnwUD2PzvRe76UO8UxhxDeRXQjTXLMQBxhYP+xf5J/gwYDJDEx+2EgwN6j+35b6oAgfF0YClhhK45GboANJgATwBDL8lyPsiTzjzqCIGghosBs0DyxYIAEUARP/41EIQ+YUBCLoQYQVJgF5GNcA1pEk6JGbFQBL2ofUed5MWnANjCoCbY3ta5tIDWkzdmNG+Bj3xp2DcRFtqHNmrlfXm+Wv4zsUK/InrdZ8wy9+zGbfwgxq3QDXhGF1wXz7aySAQ7jInLjwjUwLjFv7tgNeKI2dwYAAP//HMgxkAAAAAZJREFUAwCILv9QVBMy1gAAAABJRU5ErkJggg=="};
  var WORDS=[['banana',/banana|peel|slip/],['bees',/\bbees?\b|wasp|hornet|swarm/],['fog',/fog|mist|smoke|cloud/],['spikes',/spike|trap|thorn/],['anvil',/anvil|weight|crush/],['freeze',/freez|ice|frost|snow|blizzard/],
    ['storm',/storm|thunder|lightning|zap|shock/],['lightsout',/light|dark|blind|blackout/],['dizzy',/dizzy|spin|drunk|confus/],['quake',/quake|shake|tremor/],['tornado',/tornado|wind|twister|hurricane/],
    ['lava',/lava|fire|flame|burn|magma/],['piano',/piano/],['gravity',/gravity|flip|upside/],['meteor',/meteor|comet|asteroid|star/],['blackhole',/black ?hole|void|vortex/],['bomb',/./]];
  var S={on:false,account:false,items:[],boxes:[],daily:{done:0,ready:false},price:0,sel:null,shown:undefined,busy:false,sending:false,nw:{},clicked:{},seq:0,fresh:{},later:null,fall:null,skip:{},me:null,pop:false};
  var el={root:null,grid:null,dp:null,big:null,sl:null,tag:null,box:null,pop:null,fx:null};
  function $(s,p){ return (p||document).querySelector(s); }
  function esc(t){ return X.esc(t); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r,still?0:ms); }); }
  function img(id,size,cls){ return '<img class="iv-px'+(cls?' '+cls:'')+'" alt="" width="'+size+'" height="'+size+'" src="data:image/png;base64,'+ART[id]+'">'; }
  function juice(n){ return '<span class="iv-ju">'+X.pix('suns',n)+'</span>'; }
  function rect(n){ return n.getBoundingClientRect(); }
  function live(){ return DEMO?demo.live:X.roomOpen!==false; }
  function need(){ return !DEMO&&X.twitchNeeded&&X.twitchNeeded(); }
  function item(key){ for(var i=0;i<S.items.length;i++) if(S.items[i].key===key) return S.items[i]; return null; }
  function copy(thing,not){ for(var i=0;i<S.items.length;i++) if(S.items[i].thing===thing&&S.items[i].key!==not) return S.items[i]; return null; }
  function cap(){ return (X.pts&&X.pts.cap)||1000; }
  function mv(n,ms,ease,o){ if(still){ n.style.transition='none'; for(var k0 in o) n.style[k0]=o[k0]; return Promise.resolve(); }
    n.style.transition=Object.keys(o).map(function(k){ return k.replace(/[A-Z]/g,function(c){ return '-'+c.toLowerCase(); })+' '+ms+'ms '+ease; }).join(','); for(var k in o) n.style[k]=o[k]; return wait(ms+40); }
  function tween(n,to,fmt){ fmt=fmt||function(v){ return v; }; var from=n._v==null?to:n._v; n._v=to; if(from===to||still){ n.textContent=fmt(to); return; } var t0=performance.now(), id=n._id=(n._id||0)+1;
    (function step(now){ if(n._id!==id) return; var k=Math.min(1,(now-t0)/380), e=1-Math.pow(1-k,3); n.textContent=fmt(Math.round(from+(to-from)*e)); if(k<1) requestAnimationFrame(step); })(t0); }

  /* ================================================================ a card */
  function art(c,n){ if(c.sprite) return X.cardArt({sprite:c.sprite,name:c.name},n);
    if(String(c.thing).indexOf('c:')!==0) return '<span class="iv-ico">'+X.pix('item',n)+'</span>';
    var w=String(c.name||'').toLowerCase(), i; for(i=0;i<WORDS.length;i++) if(WORDS[i][1].test(w)) return img(WORDS[i][0],n); return img('bomb',n); }
  function card(c,o){ o=o||{}; var g=Math.max(0,Math.min(4,c.grade|0)), nm=String(c.name||'');
    return '<button type="button" class="iv-c" data-id="'+esc(c.key||c.thing)+'" style="--rc:'+RC[g]+'" aria-label="'+esc(nm)+', '+GN[g]+', '+(c.cost|0)+' Juice">'
      +'<span class="iv-gr">'+GN[g]+'</span><span class="iv-nm'+(nm.length>13?' iv-xs':nm.length>10?' iv-sm':'')+'"><span>'+esc(nm)+'</span></span><span class="iv-art">'+art(c,64)+'</span>'
      +(o.nw?'<i class="iv-new">NEW</i>':'')
      +'<span class="iv-oc">'+juice(24)+'<b class="iv-num">'+(c.cost|0)+'</b></span></button>'; }
  function liq(full){ var h='<span class="iv-liq'+(full?' iv-full':'')+'"><span class="iv-lv">'; [[14,0],[40,.5],[66,.2],[88,.8],[52,1]].forEach(function(b){ h+='<i class="iv-bb" style="left:'+b[0]+'%;animation-delay:'+b[1]+'s"></i>'; }); return h+'</span></span>'; }

  /* ================================================================ the page */
  function build(){ if(el.root) return;
    var d=document.createElement('div'); d.className='iv'; d.id='cdinv'; d.hidden=pacts.hidden;
    d.innerHTML='<div class="iv-tray"><div class="iv-grid"></div></div>'
      +'<div class="iv-dp iv-empty"><div class="iv-big"></div><div class="iv-inf"><div class="iv-g"></div><div class="iv-n"></div><div class="iv-d"></div>'
      +'<div class="iv-left"><b class="iv-num"></b><span></span></div><button type="button" class="iv-send">Send'+juice(24)+'<b class="iv-num"></b></button></div>'
      +'<button type="button" class="iv-none"></button></div>';
    pacts.parentNode.insertBefore(d,pacts.nextSibling);
    el.root=d; el.grid=$('.iv-grid',d); el.dp=$('.iv-dp',d); el.big=$('.iv-big',d);
    /* the slice of the Juice bar a send will take, and its tag */
    var m=document.getElementById('dpmeter'), w=document.getElementById('dpwrap');
    if(m&&w){ el.sl=document.createElement('i'); el.sl.className='iv-sl iv-hid'; m.appendChild(el.sl); el.tag=document.createElement('b'); el.tag.className='iv-tag iv-num iv-hid'; w.appendChild(el.tag); }
    el.fx=document.createElement('canvas'); el.fx.className='iv-fx'; document.body.appendChild(el.fx);
    d.addEventListener('click',function(e){ var t=e.target, c=t.closest&&t.closest('.iv-grid .iv-c');
      if(t.closest('.iv-none')){ if(need()&&X.twConnect) X.twConnect(); return; }
      if(t.closest('.iv-send')){ send(); return; }
      if(t.closest('.iv-buy')){ buy(); return; }
      if(c&&!S.busy){ pick(c.getAttribute('data-id')); } });
    $('.iv-tray',d).addEventListener('wheel',function(e){ var tr=e.currentTarget; if(tr.scrollWidth<=tr.clientWidth||Math.abs(e.deltaX)>Math.abs(e.deltaY)) return; tr.scrollLeft+=e.deltaY; e.preventDefault(); },{passive:false});
    new MutationObserver(function(){ d.hidden=pacts.hidden; if(!d.hidden){ size(); ui(); } else slice(); }).observe(pacts,{attributes:true,attributeFilter:['hidden']});
    root.addEventListener('resize',size); if(root.ResizeObserver) new ResizeObserver(size).observe(d);
    /* the box in the top bar: today's daily box and the streak it is part of */
    var tb=document.getElementById('topbar'), before=document.getElementById('pbonus2')||document.getElementById('pchip');
    if(tb&&before){ el.box=document.createElement('button'); el.box.type='button'; el.box.className='tbb iv-box'; el.box.id='ivbox'; el.box.hidden=true; el.box.title='Daily box'; el.box.setAttribute('aria-haspopup','dialog'); tb.insertBefore(el.box,before);
      el.box.addEventListener('click',function(){ if(S.pop) popClose(); else popOpen(); }); }
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&S.pop&&!S.busy) popClose(); });
    document.addEventListener('pointerdown',function(e){ if(S.pop&&!S.busy&&el.pop&&!el.pop.contains(e.target)&&!(el.box&&el.box.contains(e.target))) popClose(); });
    size(); }
  /* the room the panel leaves us (the stream above takes what it needs first): the cards are drawn as big as it allows */
  function availH(){ var pts=el.root.closest('.points'); if(!pts) return 0; var cs=getComputedStyle(pts), used=0, n=0;
    if(cs.display==='grid'){ var pt=parseFloat(cs.paddingTop)||0, pb=parseFloat(cs.paddingBottom)||0, pl=pts.querySelector('.pline'),
      top=rect(el.root).top-rect(pts).top-pts.clientTop-pt, bot=pl&&pl.offsetHeight&&getComputedStyle(pl).position!=='absolute'?pl.offsetHeight+(parseFloat(cs.rowGap)||0):0;
      return pts.clientHeight-pt-pb-Math.max(0,top)-bot; }
    [].forEach.call(pts.children,function(c){ var st=getComputedStyle(c); if(c.hidden||st.display==='none'||st.position==='absolute') return; n++;
      if(c===pstore){ var n2=0; [].forEach.call(c.children,function(k){ if(k.hidden||getComputedStyle(k).display==='none') return; n2++; if(k!==el.root) used+=k.offsetHeight; }); used+=(parseFloat(st.rowGap)||0)*Math.max(0,n2-1); }
      else used+=c.offsetHeight; });
    used+=(parseFloat(cs.rowGap)||0)*Math.max(0,n-1);
    return pts.clientHeight-(parseFloat(cs.paddingTop)||0)-(parseFloat(cs.paddingBottom)||0)-used; }
  function size(){ if(!el.root||el.root.hidden||!S.on) return; var fixed=!X.phone()&&root.matchMedia('(min-width:1000px)').matches&&!!el.root.closest('.points'), h, z=1;
    el.root.classList.toggle('iv-fixed',fixed);
    if(fixed){ h=Math.max(120,Math.min(250,availH()-2)); el.root.style.height=h+'px'; z=Math.max(.55,Math.min(1,(h-36)/156/1.2)); } else el.root.style.height='';
    z=Math.round(z*100)/100; el.root.classList.toggle('iv-tight',fixed&&(z<.9||el.dp.clientWidth<340)); if(String(z)!==el.root.style.getPropertyValue('--iz')){ el.root.style.setProperty('--iz',z); slots(); } slice(); }

  /* ================================================================ the tray */
  var lastSlots=0;
  function slots(){ if(!el.root) return; var tr=$('.iv-tray',el.root), z=parseFloat(el.root.style.getPropertyValue('--iz'))||1, n=Math.max(3,Math.floor((tr.clientWidth-12)/(132*z))); if(n!==lastSlots){ lastSlots=n; if(!S.busy) tiles(); } }
  function buyTile(){ if(!S.price) return ''; var no=!need()&&(X.pts?X.pts.n:0)<S.price;
    return '<button type="button" class="iv-buy'+(no?' iv-no':'')+'" aria-label="Buy a random item box for '+S.price+' Juice"><span class="iv-gr">Random</span><span class="iv-nm"><span>Item Box</span></span>'
      +'<span class="iv-art">'+img('daily',64)+'</span><span class="iv-oc">'+juice(24)+'<b class="iv-num">'+S.price+'</b></span></button>'; }
  function tiles(){ var h=buyTile(), n=Math.max((lastSlots||5)-(h?1:0),S.items.length), i, c;
    for(i=0;i<n;i++){ c=S.items[i]; h+=c?card(c,{nw:S.nw[c.key]}):'<span class="iv-emp"></span>'; }
    flip(function(){ el.grid.innerHTML=h; }); marks(); }
  function marks(){ var n=X.pts?X.pts.n:0, bb=$('.iv-buy',el.grid); if(bb) bb.classList.toggle('iv-no',!need()&&n<S.price); [].forEach.call(el.grid.querySelectorAll('.iv-c'),function(c){ var it=item(c.getAttribute('data-id')); c.classList.toggle('iv-sel',c.getAttribute('data-id')===S.sel); c.classList.toggle('iv-no',!!it&&it.cost>n); });
    var tab=$('#ptabs [data-pt="spawn"]'), dot=tab&&$('.iv-dot',tab), any=Object.keys(S.nw).length>0; if(tab&&any&&!dot){ dot=document.createElement('i'); dot.className='iv-dot'; tab.appendChild(dot); } else if(dot&&!any) dot.remove(); }
  /* a tray that changed: the cards that stay glide to their new places, a new one pops in */
  function flip(render){ var old={}, first=!$('.iv-c',el.grid);
    [].forEach.call(el.grid.querySelectorAll('.iv-c'),function(c){ var r=rect(c); old[c.getAttribute('data-id')]={x:r.left,y:r.top}; });
    render(); if(still) return;
    [].forEach.call(el.grid.querySelectorAll('.iv-c'),function(c){ var o=old[c.getAttribute('data-id')], r=rect(c);
      if(!o){ if(!first) c.classList.add('iv-born'); return; }
      var dx=o.x-r.left, dy=o.y-r.top;
      if(dx||dy){ c.style.transition='none'; c.style.transform='translate('+dx+'px,'+dy+'px)'; void c.offsetWidth; c.style.transition='transform .34s cubic-bezier(.3,1.2,.4,1)'; c.style.transform=''; setTimeout(function(){ c.style.transition=''; },360); } }); }
  function pick(id){ S.sel=id; if(S.nw[id]){ var it=item(id); delete S.nw[id]; if(it) S.clicked[it.thing]=1; var c=$('.iv-c[data-id="'+id+'"] .iv-new',el.grid); if(c) c.remove(); if(!Object.keys(S.nw).length) api.seen().catch(function(){}); } ui(); }

  /* ================================================================ what is shown beside the tray, and the Juice bar */
  function slice(){ if(!el.sl) return; var c=item(S.sel), n=X.pts?X.pts.n:0, k=cap(), show=!!c&&!S.sending&&live()&&S.on&&el.root&&!el.root.hidden&&!need(), ok=c&&c.cost<=n, a, w;
    if(show){ var pp=el.root.closest('.points'); if(pp&&rect(el.sl.parentNode).left>rect(pp).right-8) show=false; }   /* (a small window can push the bar out of the panel) */
    if(!show){ el.sl.classList.add('iv-hid'); el.tag.classList.add('iv-hid'); return; }
    if(ok){ a=(n-c.cost)/k*100; w=c.cost/k*100; } else { a=n/k*100; w=(c.cost-n)/k*100; }
    a=Math.max(0,Math.min(100,a)); w=Math.max(0,Math.min(100-a,w));
    el.sl.className='iv-sl'+(ok?'':' iv-bad'); el.sl.style.left=a+'%'; el.sl.style.width=w+'%';
    el.tag.className='iv-tag iv-num'+(ok?'':' iv-bad'); el.tag.style.left=(a+w/2)+'%'; tween(el.tag,ok?c.cost:c.cost-n,ok?function(v){ return '-'+v; }:function(v){ return v+' short'; }); }
  function ui(){ if(!el.root) return; if(S.sel&&!item(S.sel)&&!S.sending) S.sel=null;
    var c=item(S.sel), n=X.pts?X.pts.n:0, on=live(), ok=!!c&&c.cost<=n, inf=$('.iv-inf',el.dp), none=$('.iv-none',el.dp);
    marks(); slice();
    none.textContent=need()?'Sign in with Twitch to get your first item box.':S.items.length?'Pick a card to send.':'Open a box to get your first card.'; none.classList.toggle('iv-go',!!need());
    function nums(){ if(!c) return; var l=$('.iv-left',el.dp), b=$('.iv-send',el.dp); l.classList.toggle('iv-bad',on&&!ok);
      if(!on){ l.firstChild.hidden=true; l.lastChild.textContent='Offline. Your cards are kept.'; }
      else { l.firstChild.hidden=false; tween(l.firstChild,ok?n-c.cost:c.cost-n); l.lastChild.textContent=ok?' Juice left after':' more Juice needed'; }
      b.classList.toggle('iv-off',!ok||!on); b.disabled=!ok||!on; tween(b.lastChild,c.cost); }
    if(S.sel!==S.shown){ S.shown=S.sel; [].forEach.call(el.big.children,function(o){ o.className='iv-c iv-out'; setTimeout(function(){ o.remove(); },still?0:180); });
      el.dp.classList.toggle('iv-empty',!c);
      if(c){ var d=document.createElement('div'); d.innerHTML=card(c); d=d.firstChild; d.classList.add('iv-in'); d.tabIndex=-1; el.big.appendChild(d);
        inf.classList.add('iv-fade'); setTimeout(function(){ if(S.shown!==c.key) return; var g=Math.max(0,Math.min(4,c.grade|0)); el.dp.style.setProperty('--rc',RC[g]); $('.iv-g',el.dp).textContent=GN[g]; $('.iv-n',el.dp).textContent=c.name||''; $('.iv-d',el.dp).textContent=c.text||''; nums(); inf.classList.remove('iv-fade'); },still?0:150); } }
    else nums();
    boxDraw(); }

  /* ================================================================ sparks and juice: one canvas over the whole page */
  var FX=[], fxOn=false;
  /* (2026-12-17) the canvas is only in the page while something is drawn: even an empty canvas over the Twitch player makes
     Twitch refuse to autoplay ("style visibility"), so the stream landed paused */
  function fxIdle(){ if(!fxOn&&!pouring) el.fx.style.display='none'; }
  function canvas(){ var c=el.fx; c.style.display='block'; if(c.width!==root.innerWidth||c.height!==root.innerHeight){ c.width=root.innerWidth; c.height=root.innerHeight; } return c.getContext('2d'); }
  function dot(g,x,y,s,c){ x=Math.round(x/2)*2; y=Math.round(y/2)*2; g.fillStyle='#000'; g.fillRect(x-2,y-2,s+4,s+4); g.fillStyle=c; g.fillRect(x,y,s,s); }
  function fx(list){ if(still) return; FX=FX.concat(list); if(fxOn) return; fxOn=true; var g=canvas();
    (function f(){ if(pouring){ requestAnimationFrame(f); return; } g.clearRect(0,0,el.fx.width,el.fx.height); for(var i=FX.length-1;i>=0;i--){ var z=FX[i]; z.x+=z.vx; z.y+=z.vy; z.vy+=z.g==null?.3:z.g; z.vx*=.97; if(--z.l<=0){ FX.splice(i,1); continue; }
        g.globalAlpha=Math.min(1,z.l/8); dot(g,z.x,z.y,z.s,z.c); }
      g.globalAlpha=1; if(FX.length) requestAnimationFrame(f); else { fxOn=false; g.clearRect(0,0,el.fx.width,el.fx.height); fxIdle(); } })(); }
  function ring(x,y,col,n,v){ var L=[], i, an; for(i=0;i<n;i++){ an=i/n*6.283; L.push({x:x,y:y,vx:Math.cos(an)*v,vy:Math.sin(an)*v,g:.1,s:i%2?6:4,c:i%2?'#ffe2a8':col,l:14}); } fx(L); }
  /* the Juice leaves the lit slice of the bar as a stream of drops, arcs over, and fills the card: the level in the card
     is the juice that has landed */
  var pouring=false;
  function pour(c,big){ return new Promise(function(done){ if(still||!el.sl){ var l0=$('.iv-lv',big); if(l0) l0.style.height='100%'; if(el.sl) el.sl.classList.add('iv-hid'); if(el.tag) el.tag.classList.add('iv-hid'); done(); return; }
    var g=canvas(), u=el.sl, tag=el.tag, chip=document.getElementById('pchip'), up=u.offsetParent&&rect(u).height?rect(u):chip&&chip.offsetParent?rect(chip):rect(big), p=rect(big), lv=$('.iv-lv',big), W=el.fx.width, H=el.fx.height;
    var total=Math.min(170,Math.round(46+c.cost*1.1)), D=Math.min(1500,620+c.cost*8), w0=parseFloat(u.style.width)||0, sy=up.top+up.height/2, ex=p.left+p.width/2, ey=p.top+14;
    var parts=[], sp=[], em=0, arr=0, t0=performance.now(), endT=0, COL=['#ffab3d','#f58a12','#ffd68a','#ffc56a'], R=Math.random, i;
    pouring=true; u.style.transition='none'; tag._id=(tag._id||0)+1;
    (function frame(now){ var t=now-t0, k=Math.min(1,t/D), want=Math.floor(total*k*k*(3-2*k));
      while(em<want){ var x0=up.left+Math.max(6,up.width)*(1-em/total)*(.75+R()*.25); parts.push({x0:x0,y0:sy,y1:ey,x1:ex+(R()*p.width*.4-p.width*.2),cx:(x0+ex)/2+(R()*30-15),cy:Math.min(sy,ey)-60-R()*50,t:now,d:400+R()*140,s:4+2*(R()*3|0),c:COL[R()*4|0]}); em++; }
      var left=1-em/total; u.style.width=(w0*left)+'%'; tag.textContent='-'+Math.round(c.cost*left); if(left<=0){ u.classList.add('iv-hid'); tag.classList.add('iv-hid'); }
      g.clearRect(0,0,W,H);
      var lvl=arr/total, surf=p.top+p.height*(1-lvl*.98);
      for(i=parts.length-1;i>=0;i--){ var q=parts[i], a=(now-q.t)/q.d;
        if(a>=1){ parts.splice(i,1); arr++; if(R()<.55) sp.push({x:q.x1,y:Math.max(ey+8,surf),vx:R()*3.6-1.8,vy:-(2+R()*3.4),s:4,c:q.c,l:0}); continue; }
        var e=a*a*.55+a*.45, m=1-e; dot(g,m*m*q.x0+2*m*e*q.cx+e*e*q.x1-q.s/2,m*m*q.y0+2*m*e*q.cy+e*e*q.y1-q.s/2,q.s,q.c); }
      for(i=sp.length-1;i>=0;i--){ var z=sp[i]; z.x+=z.vx; z.y+=z.vy; z.vy+=.34; z.l++; if(z.l>34||(z.vy>0&&z.y>surf+6&&!z.free)){ sp.splice(i,1); continue; } dot(g,z.x,z.y,z.s,z.c); }
      lv.style.height=(lvl*100)+'%';
      if(!endT) big.style.transform='rotate('+(Math.sin(now/85)*1.2*Math.min(1,parts.length/12)).toFixed(2)+'deg) translateY('+(lvl*3).toFixed(1)+'px)';
      if(arr>=total&&!endT){ endT=now; big.style.transform=''; big.classList.add('iv-charge');
        for(i=0;i<18;i++){ var an=i/18*6.283; sp.push({x:p.left+p.width/2,y:p.top+p.height/2,vx:Math.cos(an)*(5+R()*3),vy:Math.sin(an)*(5+R()*3)-2,s:i%2?6:4,c:i%3?'#ffe2a8':'#fff',l:8,free:1}); } }
      if(endT&&now-endT>260&&done){ u.style.transition=''; done(); done=null; }
      if(endT&&!sp.length&&!done){ g.clearRect(0,0,W,H); pouring=false; fxIdle(); return; }
      requestAnimationFrame(frame); })(t0); }); }

  /* ================================================================ sending: the Juice fills the card, the card goes
     into a crate, the lid slams, the label goes on, the crate flies up to the stream. One movement at a time. */
  function fixed(cls,html){ var d=document.createElement('div'); d.className=cls; d.innerHTML=html||''; document.body.appendChild(d); return d; }
  function send(){ var c=item(S.sel); if(S.busy||!c) return; if(need()){ if(X.twConnect) X.twConnect(); return; }
    if(!live()||!X.pts||c.cost>X.pts.n) return;
    S.busy=true; var id=c.thing, key=c.key, next=copy(id,key), card0={thing:c.thing,name:c.name,text:c.text,grade:c.grade,cost:c.cost,sprite:c.sprite,n:1}, big=$('.iv-c:not(.iv-out)',el.big), btn=$('.iv-send',el.dp), fill=document.getElementById('dpfill');
    var call=api.send(id).then(function(r){ return {ok:r}; },function(e){ return {err:e}; });
    /* the small card leaves the tray the moment Send is clicked (Mott) */
    var gc=$('.iv-c[data-id="'+key+'"]',el.grid); delete S.nw[key];
    S.items.splice(S.items.indexOf(c),1); if(gc) gc.classList.add('iv-gone'); setTimeout(function(){ if(S.busy) tiles(); },still?0:260);
    S.sending=true; var go=Promise.resolve();
    go=go.then(function(){ btn.classList.add('iv-press'); if(el.sl) el.sl.classList.add('iv-hot'); return wait(190); })
    .then(function(){ btn.classList.remove('iv-press'); if(el.sl) el.sl.classList.remove('iv-hot'); $('.iv-inf',el.dp).classList.add('iv-fade'); big.classList.remove('iv-in'); big.insertAdjacentHTML('beforeend',liq());
      /* the bar itself drops under the lit slice, so the slice is all that is left to pour */
      if(fill){ fill.style.transition='none'; } X.pts.n=Math.max(0,X.pts.n-card0.cost); X.drawPoints(); if(fill){ void fill.offsetWidth; fill.style.transition=''; }
      marks(); return pour(card0,big); })
    .then(function(){ return call; })
    .then(function(r){ if(r.err) return back(r.err,big,card0);
      if(X.spent&&r.ok&&r.ok.request) X.spent(r.ok.request,card0.name,'drop');
      return ship(card0,big).then(function(){ S.sending=false; S.busy=false; S.shown=undefined; take(r.ok,true); S.sel=next&&item(next.key)?next.key:null; ui(); X.pmsg('"'+card0.name+'" is on its way. Watch the stream!','ok'); }); })
    .catch(function(){ S.sending=false; S.busy=false; S.shown=undefined; refresh(); }); }
  /* it couldn't go: the juice runs back out of the card, the card is back in the tray, and the page says why */
  function back(err,big,c){ var e=String(err&&err.message||''), lv=$('.iv-lv',big); if(lv){ lv.style.transition='height .35s ease-in'; lv.style.height='0%'; }
    return wait(380).then(function(){ S.sending=false; S.busy=false; S.shown=undefined; X.once(big,'no',450);
      X.pmsg(e==='room closed'?'The streamer\'s game isn\'t running right now. Your card is kept.':e==='no item'?'That card is gone.':(X.spendErr?X.spendErr(err):e),'bad');
      X.myPoints(); return refresh(true); }); }
  function ship(c,big){ var p=rect(big), g=Math.max(0,Math.min(4,c.grade|0)), ph=X.phone(), CS=ph?132:176, k=CS/256, pts=el.root.closest('.points'), base=pts?rect(pts).top:p.top-20;
    var SX=Math.round(Math.max(8,Math.min(root.innerWidth-CS-8,p.left+p.width/2-CS/2))), SY=Math.round(Math.max(8,Math.min(p.top-CS*.8,base-CS*.72)));
    var sh=fixed('iv-ship',img('crBack',CS,'iv-bk')+img('crFront',CS,'iv-fr')+img('crLid',CS,'iv-lid')+'<span class="iv-lab"><i></i>from '+esc(X.me||'you')+'</span>'), lid=$('.iv-lid',sh), lab=$('.iv-lab',sh), f=fixed('iv-fly',card(c));
    sh.style.cssText='left:'+SX+'px;top:'+(SY+60)+'px;width:'+CS+'px;height:'+CS+'px;opacity:0;--rc:'+RC[g]; lid.style.top=(-110*k)+'px'; lab.style.left=(74*k)+'px'; lab.style.top=(150*k)+'px'; lab.style.fontSize=Math.round(20*k)+'px';
    var fc=f.firstChild, cw=120, s0=p.width/cw, s1=CS*.33/cw; fc.insertAdjacentHTML('beforeend',liq(1)); f.style.cssText='left:'+p.left+'px;top:'+p.top+'px;transform:scale('+s0+') rotate(0deg);display:none';
    function end(){ sh.remove(); f.remove(); }
    if(still){ end(); return Promise.resolve(); }
    return wait(60).then(function(){ void sh.offsetWidth; return mv(sh,280,'cubic-bezier(.3,1.5,.5,1)',{top:SY+'px',opacity:1}); }).then(function(){ return wait(60); })
    /* the card lifts out of the pane to above the crate */
    .then(function(){ f.style.display='block'; f.style.zIndex=505; big.style.visibility='hidden'; void f.offsetWidth; return mv(f,440,'cubic-bezier(.5,0,.2,1)',{left:(SX+CS/2-cw*s1/2)+'px',top:(SY-CS*.22)+'px',transform:'scale('+s1+') rotate(-9deg)'}); })
    .then(function(){ f.style.zIndex=501; return wait(90); })
    /* it drops in */
    .then(function(){ return mv(f,230,'cubic-bezier(.6,0,1,.7)',{top:(SY+CS*.46)+'px',transform:'scale('+s1+') rotate(0deg)'}); }).then(function(){ return wait(70); })
    /* the lid slams */
    .then(function(){ lid.style.opacity=1; return mv(lid,130,'ease-in',{top:'0px'}); })
    .then(function(){ f.style.display='none'; sh.classList.add('iv-shake'); var D=[], i, sd; for(i=0;i<14;i++){ sd=i%2?1:-1; D.push({x:SX+CS/2+sd*(CS*.24+Math.random()*CS*.12),y:SY+CS*.42,vx:sd*(1.5+Math.random()*3),vy:-(1+Math.random()*2.5),g:.12,s:i%3?4:6,c:i%2?'#d9c7a0':'#a8946c',l:16+Math.random()*12}); } fx(D); return wait(260); })
    /* the label is slapped on */
    .then(function(){ lab.style.opacity=1; return mv(lab,110,'ease-in',{transform:'rotate(-5deg) scale(1)'}); })
    .then(function(){ sh.classList.remove('iv-shake'); void sh.offsetWidth; sh.classList.add('iv-shake'); return wait(330); })
    /* the crate dips, then flies up past the stream */
    .then(function(){ sh.classList.remove('iv-shake'); return mv(sh,140,'ease-out',{top:(SY+14)+'px'}); })
    .then(function(){ var tr=setInterval(function(){ var q=rect(sh), L=[], i; for(i=0;i<3;i++) L.push({x:q.left+CS*.25+Math.random()*CS*.5,y:q.top+CS*.9,vx:Math.random()*2-1,vy:2+Math.random()*2,g:.2,s:i?4:6,c:['#ffab3d','#ffd68a','#f58a12'][i],l:14+Math.random()*10}); fx(L); },28);
      return mv(sh,480,'cubic-bezier(.6,0,.9,.35)',{top:(-CS-60)+'px'}).then(function(){ clearInterval(tr); }); })
    .then(end,function(){ end(); }); }

  /* ================================================================ boxes
     A box that dropped on this chatter (or the welcome box) falls in over the middle of the stream and rests just inside its lower
     edge (box and hint both on the stream, so nothing under the stream, such as the ad banner, is ever covered) until it is clicked. The daily box and its streak live behind the box in the top bar. */
  function host(){ var s=document.getElementById('stream'); if(s&&!s.hidden&&s.offsetParent){ var r=rect(s); if(r.height>80) return r; } return null; }
  function fallShow(){ if(S.fall||S.busy||S.pop||!S.on||need()||document.hidden) return; var b=null, i; for(i=0;i<S.boxes.length;i++) if(!S.skip[S.boxes[i].id]){ b=S.boxes[i]; break; } if(!b) return;
    var ph=X.phone(), Z=ph?84:120, h=host(), x=h?h.left+h.width/2:root.innerWidth/2, y=h?h.bottom-Z-46:Math.min(root.innerHeight*.3,220);
    var f=fixed('iv-fall','<button type="button" aria-label="Open the item box">'+img('daily',Z)+'</button><span class="iv-hint">Click to open</span>'); S.fall={id:b.id,el:f};
    f.style.cssText='left:'+Math.round(x-Z/2)+'px;top:'+(-Z-40)+'px;width:'+Z+'px';
    wait(30).then(function(){ void f.offsetWidth; return mv(f,620,'cubic-bezier(.5,0,.9,.6)',{top:Math.round(y)+'px'}); })
    .then(function(){ f.classList.add('iv-down'); var L=[], i2, sd; for(i2=0;i2<10;i2++){ sd=i2%2?1:-1; L.push({x:x+sd*Z*.3,y:y+Z*.9,vx:sd*(1+Math.random()*3),vy:-(1+Math.random()*2),g:.12,s:4,c:'#cbbdf0',l:16}); } fx(L); });
    $('button',f).addEventListener('click',fallOpen); }
  function fallOpen(){ var F=S.fall; if(!F||S.busy||F.open) return; F.open=true; S.busy=true; var f=F.el, r0=rect(f);
    api.open(F.id).then(function(j){ var got=j&&j.got&&j.got[0]; f.classList.remove('iv-down'); f.classList.add('iv-shk');
      return wait(420).then(function(){ f.classList.remove('iv-shk'); $('img',f).src='data:image/png;base64,'+ART.dailyOpen; f.classList.add('iv-open'); ring(r0.left+r0.width/2,r0.top+r0.width*.4,'#ffc93a',16,6); return wait(260); })
      .then(function(){ return got?reveal(got,r0.left+r0.width/2,r0.top+r0.width*.35,j):take0(j); })
      .then(function(){ return mv(f,220,'ease-in',{opacity:0}); }).then(function(){ f.remove(); S.fall=null; S.busy=false; flush(); setTimeout(fallShow,900); }); })
    .catch(function(err){ var e=String(err&&err.message||''); S.skip[F.id]=1; F.open=false; S.busy=false; S.fall=null; f.remove();
      if(e!=='no box') X.pmsg(e==='nothing yet'?'The boxes are empty for now. Yours will wait.':(X.spendErr?X.spendErr(err):e),'bad'); refresh(); }); }
  function take0(j){ S.busy=false; take(j,true); S.busy=true; }
  /* a box bought with Juice (Mott 2026-12-17): the tray's first tile rattles, bursts open, and the card flies out like
     any box's. Same pool as every box: items and hazards, never looks. */
  function buy(){ if(S.busy||!S.price) return; var b=$('.iv-buy',el.grid); if(!b) return;
    if(need()){ if(X.twConnect) X.twConnect(); return; }
    if((X.pts?X.pts.n:0)<S.price){ X.once(b,'no',450); X.once(document.getElementById('dpmeter'),'shake',450); if(X.outOfPower) X.outOfPower(); return; }
    S.busy=true; b.classList.add('iv-shk'); b.disabled=true; var im=$('img',b), r0=rect(im);
    api.buy().then(function(j){ var got=j&&j.got&&j.got[0]; if(j&&j.points!=null&&X.pts){ X.pts.n=j.points|0; X.drawPoints(); }
      return wait(420).then(function(){ b.classList.remove('iv-shk'); im.src='data:image/png;base64,'+ART.dailyOpen; b.classList.add('iv-burst'); ring(r0.left+r0.width/2,r0.top+r0.height*.4,'#ffc93a',16,6); return wait(260); })
      .then(function(){ return got?reveal(got,r0.left+r0.width/2,r0.top+r0.height*.3,j):take0(j); })
      .then(function(){ S.busy=false; tiles(); ui(); flush(); }); })
    .catch(function(err){ var e=String(err&&err.message||''); S.busy=false; b.classList.remove('iv-shk','iv-burst'); b.disabled=false; X.once(b,'no',450);
      if(e==='not enough points'&&X.outOfPower) X.outOfPower();
      else X.pmsg(e==='nothing yet'?'The boxes are empty for now. Try again later.':e==='room closed'?'Open a streamer\'s page to buy a box.':(X.spendErr?X.spendErr(err):e),'bad');
      X.myPoints(); refresh(true); }); }
  /* a card out of a box: it rises from the box, holds a beat, then flies to its place in the tray */
  function reveal(c,x,y,j){ var g=Math.max(0,Math.min(4,c.grade|0)), ph=X.phone(), z=ph?1.1:1.5, f=fixed('iv-fly iv-rev',card(c)), w=120, h=156;
    f.style.cssText='display:block;z-index:520;left:'+(x-w/2)+'px;top:'+(y-h/2)+'px;transform-origin:50% 50%;transform:scale(.15);opacity:0;--rc:'+RC[g];
    if(still){ f.remove(); take0(j); return Promise.resolve(); }
    var ty=Math.max(8+h*(z-1)/2,y-h*z*.75);
    return wait(30).then(function(){ void f.offsetWidth; return mv(f,360,'cubic-bezier(.3,1.5,.5,1)',{top:ty+'px',transform:'scale('+z+')',opacity:1}); })
    .then(function(){ f.classList.add('iv-glow'); return wait(1000); })
    .then(function(){ f.classList.remove('iv-glow'); take0(j); var fk=S.fresh[c.thing]||(copy(c.thing)||{}).key; if(fk) S.nw[fk]=1; tiles();
      var tg=fk&&$('.iv-c[data-id="'+fk+'"]',el.grid), vis=tg&&!el.root.hidden&&el.root.offsetParent, to=vis?tg:$('#ptabs [data-pt="spawn"]')||el.box, q, s;
      if(!to||!to.offsetParent) return mv(f,260,'ease-in',{opacity:0,transform:'scale('+(z*.8)+')'});
      if(vis){ tg.classList.remove('iv-born'); var tr=tg.closest('.iv-tray'), a0=rect(tr), b0=rect(tg); if(b0.right>a0.right-8) tr.scrollLeft+=b0.right-a0.right+16; else if(b0.left<a0.left+8) tr.scrollLeft-=a0.left-b0.left+16; tg.style.visibility='hidden'; }
      q=rect(to); s=vis?q.width/w:.25;
      return mv(f,500,'cubic-bezier(.5,0,.2,1)',{left:(q.left+q.width/2-w/2)+'px',top:(q.top+q.height/2-h/2)+'px',transform:'scale('+s+')',opacity:vis?1:.2})
      .then(function(){ if(vis) tg.style.visibility=''; ring(q.left+q.width/2,q.top+q.height/2,RC[g],12,5); }); })
    .then(function(){ f.remove(); },function(){ f.remove(); }); }

  /* the top bar's box */
  function today(){ var d=S.daily||{}; return d.ready?(d.done|0)+1:(d.done|0); }
  function boxDraw(){ if(!el.box) return; var show=S.on&&!need()&&S.account; el.box.hidden=!show; if(!show){ if(S.pop) popClose(); return; }
    var d=S.daily||{}, n=d.ready?(today()===5?2:1):0, key=n+'|'+(d.ready?1:0); if(el.box.getAttribute('data-k')===key) return; el.box.setAttribute('data-k',key);
    el.box.classList.toggle('iv-rdy',n>0); el.box.innerHTML=img(n?'daily':'dailyOpen',26)+(n?'<b class="iv-ct iv-num">'+n+'</b>':''); }
  function chain(){ var d=S.daily||{}, t=Math.max(1,today()), now=new Date(), h='<h3>Daily box</h3><div class="iv-chain">', i, done, isT, day;
    for(i=1;i<=5;i++){ done=i<t||(i===t&&!d.ready); isT=i===t; day=new Date(now.getFullYear(),now.getMonth(),now.getDate()+(i-t));
      h+='<span class="iv-d'+(done?' iv-done':isT?' iv-today':'')+'" data-i="'+i+'">'+img(done?'dailyOpen':'daily',isT&&d.ready?52:40)+'<small>'+(isT?'Today':day.toLocaleDateString(undefined,{weekday:'short'}))+'</small></span><i class="iv-lk'+(done?' iv-f':'')+'"></i>'; }
    h+='<span class="iv-d iv-gold'+(t===5&&!d.ready?' iv-done':'')+'" data-i="6">'+img(t===5&&!d.ready?'streakOpen':'streak',68)+'</span></div>'
      +(d.ready?'<button type="button" class="iv-btn iv-open">Open</button>':'<button type="button" class="iv-btn iv-off" disabled>Come back tomorrow</button>');
    return h; }
  function popOpen(){ if(S.pop||S.busy||!el.box) return; S.pop=true; el.box.setAttribute('aria-expanded','true');
    if(!el.pop){ el.pop=fixed('iv-pop',''); el.pop.setAttribute('role','dialog'); el.pop.setAttribute('aria-label','Daily box'); el.pop.addEventListener('click',function(e){ if(e.target.closest('.iv-open')) daily(); }); }
    el.pop.innerHTML=chain(); el.pop.hidden=false; popPlace(); el.pop.classList.remove('iv-on'); void el.pop.offsetWidth; el.pop.classList.add('iv-on'); }
  function popPlace(){ if(!el.pop||!el.box) return; var b=rect(el.box), sd=document.getElementById('side'), sr=sd&&sd.offsetParent&&!X.phone()?rect(sd):null, w=Math.min(440,root.innerWidth-16), l=Math.max(8,Math.min(root.innerWidth-w-8,b.right-w+60));
    /* beside the stream, never over it: the popup takes the side panel's place */
    if(sr&&sr.width>=320){ w=Math.min(440,sr.width); l=Math.round(sr.right-w); } el.pop.style.width=w+'px'; el.pop.style.left=l+'px'; var hs=host(), top=Math.round(b.bottom+10), over=!!hs&&l<hs.right&&l+w>hs.left&&top<hs.bottom; if(over) top=Math.round(Math.min(hs.bottom+6,root.innerHeight-230)); el.pop.classList.toggle('iv-far',over); el.pop.style.top=top+'px'; el.pop.style.setProperty('--ax',Math.round(b.left+b.width/2-l)+'px'); }
  function popClose(){ S.pop=false; if(el.box) el.box.setAttribute('aria-expanded','false'); if(el.pop){ el.pop.classList.remove('iv-on'); el.pop.hidden=true; } setTimeout(fallShow,600); }
  /* today's box opens: it shakes, the lid bursts off in a flash, the card rises out and flies to the tray. On the fifth
     day in a row the gold box at the end of the chain opens the same way right after. */
  function daily(){ if(S.busy||!S.daily.ready) return; S.busy=true; var t=today(), btn=$('.iv-btn',el.pop); btn.classList.add('iv-press'); btn.disabled=true;
    api.daily().then(function(j){ var got=(j&&j.got)||[], seq=mv(btn,160,'ease-in',{opacity:0});
      function one(cell,c,open){ var im=$('img',cell), r;
        return seq.then(function(){ cell.classList.add('iv-shk'); return wait(520); })
        .then(function(){ cell.classList.remove('iv-shk'); r=rect(im); im.src='data:image/png;base64,'+ART[open]; cell.classList.add('iv-burst'); ring(r.left+r.width/2,r.top+r.height*.4,'#ffc93a',16,6); return wait(280); })
        .then(function(){ return c?reveal(c,r.left+r.width/2,r.top+r.height*.3,j):null; })
        .then(function(){ cell.classList.remove('iv-burst','iv-today'); cell.classList.add('iv-done'); var lk=cell.nextElementSibling; if(lk&&lk.classList.contains('iv-lk')) lk.classList.add('iv-f'); return wait(260); }); }
      var cell=$('.iv-d[data-i="'+t+'"]',el.pop), gold=$('.iv-gold',el.pop), streak=got.length>1&&got[1].streak;
      seq=one(cell,got[0],'dailyOpen');
      if(streak) seq=one(gold,got[1],'streakOpen');
      return seq.then(function(){ S.busy=false; take(j,true); if(S.pop){ var b=$('.iv-btn',el.pop); b.className='iv-btn iv-off'; b.textContent='Come back tomorrow'; b.style.transition='opacity .2s'; b.style.opacity=1; } flush(); }); })
    .catch(function(err){ var e=String(err&&err.message||''); S.busy=false; btn.classList.remove('iv-press'); btn.disabled=false; btn.style.opacity=1;
      X.pmsg(e==='nothing yet'?'The boxes are empty for now. Try again later.':e==='come back tomorrow'?'You already opened today\'s box.':(X.spendErr?X.spendErr(err):e),'bad'); refresh().then(function(){ if(S.pop) el.pop.innerHTML=chain(); }); }); }

  /* ================================================================ the database's answers */
  function take(j,mine){ if(!j||typeof j!=='object') return; if(!j.inv){ if(S.on){ S.on=false; mode(); } return; }
    if(S.busy){ S.later=j; return; }
    var was=S.on; S.on=true; S.account=!!j.account; build();
    /* one slot per copy: a copy already in the tray keeps its key (and its place), a copy that is new to the tray gets a
       new key, and is marked NEW when the database says so */
    var had={}, out=[]; S.fresh={};
    S.items.forEach(function(c){ (had[c.thing]=had[c.thing]||[]).push(c.key); });
    (j.items||[]).forEach(function(c){ var keys=had[c.thing]||[], n=Math.max(1,c.n|0), i, k, o;
      for(i=0;i<n;i++){ o={}; for(k in c) o[k]=c[k]; o.n=1;
        if(i<keys.length) o.key=keys[i];
        else { o.key='k'+(++S.seq); S.fresh[c.thing]=o.key; if(c['new']&&(keys.length||!S.clicked[c.thing])) S.nw[o.key]=1; }
        out.push(o); } });
    S.items=out;
    Object.keys(S.nw).forEach(function(k){ if(!item(k)) delete S.nw[k]; });
    S.boxes=j.boxes||[]; S.daily=j.daily||{done:0,ready:false}; if(j.box_price!=null) S.price=j.box_price|0;
    if(j.points!=null&&mine&&X.pts){ X.pts.n=j.points|0; X.drawPoints(); }
    if(!was) mode(); tiles(); ui(); if(!S.pop) setTimeout(fallShow,was?300:1500); }
  function flush(){ var j=S.later; S.later=null; if(j&&!S.busy) take(j); }
  function mode(){ document.documentElement.classList.toggle('invon',S.on); if(S.on){ lastSlots=0; size(); slots(); } else { slice(); boxDraw(); } }
  var asking=false, off=0, timer=0;
  function refresh(mine){ if(asking||DEMO&&!demo.data) return Promise.resolve(); asking=true; S.me=X.me;
    return api.state().then(function(j){ asking=false; take(j,mine); },function(err){ asking=false; if(/schema cache|Could not find/i.test(String(err&&err.message||''))){ off=Date.now()+300000; if(S.on){ S.on=false; mode(); } } }); }
  function tick(){ clearTimeout(timer); timer=setTimeout(tick,3000); if(document.hidden||!X.room||Date.now()<off) return;
    if(S.me!==X.me||!tick.at||Date.now()-tick.at>20000){ tick.at=Date.now(); refresh(); } }
  document.addEventListener('visibilitychange',function(){ if(!document.hidden){ tick.at=0; tick(); } });

  var api={
    state:function(){ if(DEMO) return demo.call('state'); return X.rpc('inv_state',X.withTok({q_code:X.room||'',q_name:X.me||''})); },
    open:function(id){ if(DEMO) return demo.call('open',id); return X.rpc('inv_open',X.withTok({q_name:X.me,q_box:id})); },
    daily:function(){ if(DEMO) return demo.call('daily'); return X.rpc('inv_daily',X.withTok({q_name:X.me})); },
    send:function(id){ if(DEMO) return demo.call('send',id); return X.rpc('inv_send',X.withTok({q_code:X.room,q_name:X.me,q_thing:id})); },
    buy:function(){ if(DEMO) return demo.call('buy'); return X.rpc('inv_buy_box',X.withTok({q_code:X.room||'',q_name:X.me})); },
    seen:function(){ if(DEMO) return Promise.resolve(true); return X.rpc('inv_seen',X.withTok({q_name:X.me})); }
  };
  /* ?inv=demo: a pretend inventory, nothing saved (?inv=demo&day=5 puts today on the streak day) */
  var COST=[10,20,30,50,100], POOL=[['Banana Peel','Slip and slide across the room.',0],['Bees','A swarm chases the streamer.',0],['Fog','Thick fog fills the room.',0],['Bomb','Lands lit. Three seconds to run.',1],['Anvil','A shadow grows on the floor. Then the anvil arrives.',1],
    ['Thunderstorm','A cloud that follows and zaps.',2],['Lights Out','Every torch in the room dies.',2],['Tornado','Throws anything it touches.',3],['Earthquake','The whole room shakes apart.',3],['Meteor','Chat calls down the sky.',4]];
  var demo={data:null,live:true,items:[[0,3],[1,2],[3,2],[4,1],[6,1],[7,1]],boxes:[{id:1,kind:'welcome'}],daily:{done:(+((/[?&]day=(\d)/.exec(location.search)||[])[1]||3))-1,ready:true},bid:2,
    card:function(i,n,nw){ var p=POOL[i]; return {thing:'c:'+i,n:n,'new':!!nw,name:p[0],text:p[1],by:'chat',grade:p[2],cost:COST[p[2]]}; },
    json:function(x){ var j={inv:true,account:true,items:demo.items.map(function(a){ return demo.card(a[0],a[1],a[2]); }),boxes:demo.boxes.slice(),daily:{done:demo.daily.done,ready:demo.daily.ready},points:X.pts.n,cap:1000,box_price:50}, k; for(k in (x||{})) j[k]=x[k]; return j; },
    give:function(i){ var a=demo.items.filter(function(q){ return q[0]===i; })[0]; if(a){ a[1]++; a[2]=1; } else demo.items.push([i,1,1]); },
    roll:function(streak){ var w=streak?[10,25,30,25,10]:[45,28,17,8,2], r=Math.random()*100, g=0, ids=[]; while(r>w[g]){ r-=w[g]; g++; } POOL.forEach(function(p,i){ if(p[2]===g) ids.push(i); }); return ids[Math.floor(Math.random()*ids.length)]; },
    call:function(what,a){ return new Promise(function(res,rej){ setTimeout(function(){ var i, it;
      if(what==='state') return res(demo.json());
      if(what==='open'){ demo.boxes=demo.boxes.filter(function(b){ return b.id!==a; }); i=demo.roll(false); demo.give(i); return res(demo.json({got:[demo.card(i,1,1)]})); }
      if(what==='buy'){ if(X.pts.n<50) return rej(new Error('not enough points')); X.pts.n-=50; i=demo.roll(false); demo.give(i); return res(demo.json({got:[demo.card(i,1,1)]})); }
      if(what==='daily'){ if(!demo.daily.ready) return rej(new Error('come back tomorrow')); demo.daily={done:demo.daily.done+1,ready:false}; i=demo.roll(false); demo.give(i); var got=[demo.card(i,1,1)];
        if(demo.daily.done===5){ i=demo.roll(true); demo.give(i); it=demo.card(i,1,1); it.streak=true; got.push(it); } return res(demo.json({got:got})); }
      if(what==='send'){ i=+String(a).slice(2); it=demo.items.filter(function(q){ return q[0]===i; })[0]; if(!it) return rej(new Error('no item')); it[1]--; if(it[1]<1) demo.items.splice(demo.items.indexOf(it),1);
        return res(demo.json({points:X.pts.n,request:0})); }
      res(demo.json()); },180); }); } };

  root.CDINV={draw:function(){ if(S.on&&el.root&&!S.busy){ marks(); slice(); if(S.sel) ui(); } },refresh:refresh,drop:function(){ demo.boxes.push({id:demo.bid++,kind:'drop'}); refresh(); },S:S,get on(){ return S.on; }};
  if(DEMO) demo.data={};
  (function go(){ if(!X.pts||!X.pts.known||!X.room){ setTimeout(go,300); return; } tick(); })();
})(typeof window!=='undefined'?window:this);
