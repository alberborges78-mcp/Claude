const paths={
 inicio:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 eventos:'M3 5h18v16H3z M3 10h18 M7 3v4m10-4v4 M8 15h2m4 0h2',
 pessoas:'M15 21v-2a6 5 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7m0 4q5 0 5 6',
 auditoria:'M5 3h14v18H5z M9 8h6m-6 4h6m-6 4h3',
 wifi:'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0M12 20h.01',
 check:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5',
 heart:'M12 21L3 12C-2 4 8 0 12 7c4-7 14-3 9 5z',
 report:'M3 3v18h18M8 16v-5m5 5V6m5 10V9',
 edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
 copy:'M8 8h13v13H8z M4 16H3V3h13v1',
 view:'M2 12Q12-3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 pause:'M8 5v14m8-14v14',end:'M5 5h14v14H5z',start:'M6 4l14 8L6 20z',cancel:'M5 5l14 14M19 5L5 19',
 location:'M12 22S4 14 4 9a8 8 0 1 1 16 0q0 5-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 down:'M12 3v16m-6-6 6 6 6-6',up:'M12 21V5m-6 6 6-6 6 6',
 sales:'M3 6h18v12H3zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 plans:'M3 7h18M3 17h18M8 4v6m8 4v6'
}
export const icon=k=>'<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
export const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
