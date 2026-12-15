; インストーラーに差し込む処理(tauri.conf.json の bundle.windows.nsis.installerHooks)。
;
; アプリ内の「今すぐ更新する」は、インストーラーを起動した直後にアプリ自身を終了する。
; アプリが閉じきる前にインストーラーの「起動中のアプリを閉じる」確認が走ると、
; 閉じかけのアプリを終了できず「KaitoMasquerade を終了する権限が不足しています」で止まることがある。
; そこで、その確認(CheckIfAppIsRunning)より前に、アプリが閉じるのを最大10秒待ち、
; それでも残っていれば強制終了しておく。手でインストーラーを実行したときも、開いたままのアプリを閉じてから入れ替える。

!macro NSIS_HOOK_PREINSTALL
  StrCpy $R8 0
  km_wait_app_exit:
    ; 動いていれば find が 0 を返す
    nsExec::Exec '"$SYSDIR\cmd.exe" /C tasklist /NH /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" | find /I "${MAINBINARYNAME}.exe"'
    Pop $R9
    StrCmp $R9 "0" 0 km_app_closed
    IntOp $R8 $R8 + 1
    IntCmp $R8 20 km_force_close 0 km_force_close
    Sleep 500
    Goto km_wait_app_exit
  km_force_close:
    DetailPrint "${PRODUCTNAME} を終了しています…"
    nsExec::Exec '"$SYSDIR\taskkill.exe" /F /T /IM "${MAINBINARYNAME}.exe"'
    Pop $R9
    Sleep 1500
  km_app_closed:
!macroend
