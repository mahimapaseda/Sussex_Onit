param([string]$Db)
$c = New-Object -ComObject ADODB.Connection
try {
  $c.Open("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$Db;Mode=Read")
  "opened without password"
  $c.Close()
} catch {
  $_.Exception.Message
}
