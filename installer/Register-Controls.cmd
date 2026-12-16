@echo off
rem Registers the 32-bit ActiveX controls ONITPMS.exe needs (run by the installer, as administrator).
set "SUP=%~dp0Support"
set "RS=%SystemRoot%\SysWOW64\regsvr32.exe"
for %%F in (
  Header.ocx MenuHeader.ocx THREED32.OCX
  pvFntSel.ocx PVDayView8.ocx pvtreex.ocx pvTime.ocx pvdtb80.ocx pvdt80.ocx pvText.ocx
  PVCalendar.ocx pvCurr.ocx pvxplore8.ocx pvbutton.ocx pvMask.ocx pvDateEdit.ocx
  pvprgbar.ocx pvNum.ocx PVCombo.ocx PVOutlookBar.ocx PVList.ocx PVTaskPad.ocx
  Crystl32.OCX crviewer.dll craxdrt.dll craxddt.dll cpeaut32.dll
  MSDATGRD.OCX MSSTDFMT.DLL
) do "%RS%" /s "%SUP%\%%F"
exit /b 0
