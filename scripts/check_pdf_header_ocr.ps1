param(
  [Parameter(Mandatory=$true)][string]$ImagePath,
  [Parameter(Mandatory=$true)][ValidateRange(0.0,1.0)][double]$TopFraction,
  [Parameter(Mandatory=$true)][ValidateRange(0.0,1.0)][double]$BottomFraction
)

$ErrorActionPreference = 'Stop'
if ($TopFraction -ge $BottomFraction) { throw 'The header band must have a positive height.' }
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Length -eq 1
} | Select-Object -First 1

function Wait-Result($Operation, [Type]$Type) {
  $task = $asTask.MakeGenericMethod($Type).Invoke($null, @($Operation))
  return $task.GetAwaiter().GetResult()
}

$path = (Resolve-Path -LiteralPath $ImagePath).Path
$fileType = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$file = Wait-Result ($fileType::GetFileFromPathAsync($path)) $fileType
$readMode = [Windows.Storage.FileAccessMode, Windows.Storage, ContentType=WindowsRuntime]::Read
$streamType = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$stream = Wait-Result ($file.OpenAsync($readMode)) $streamType
$decoderType = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$decoder = Wait-Result ($decoderType::CreateAsync($stream)) $decoderType
$bitmapType = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$bitmap = Wait-Result ($decoder.GetSoftwareBitmapAsync()) $bitmapType
$ocrType = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$language = $ocrType::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -match '^ko($|-)' } | Select-Object -First 1
if (-not $language) { throw 'Korean OCR language unavailable.' }
$engine = $ocrType::TryCreateFromLanguage($language)
$resultType = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime]
$result = Wait-Result ($engine.RecognizeAsync($bitmap)) $resultType

$words = @($result.Lines | ForEach-Object { $_.Words } | Where-Object {
  $_.BoundingRect.Y -ge $bitmap.PixelHeight * $TopFraction -and
  $_.BoundingRect.Y + $_.BoundingRect.Height -le $bitmap.PixelHeight * $BottomFraction
} | Sort-Object { $_.BoundingRect.X })
$left = @($words | Where-Object { $_.BoundingRect.X + $_.BoundingRect.Width -lt $bitmap.PixelWidth / 2 })
$right = @($words | Where-Object { $_.BoundingRect.X -gt $bitmap.PixelWidth / 2 })
[pscustomobject]@{
  RasterWidth = $bitmap.PixelWidth
  RasterHeight = $bitmap.PixelHeight
  Left = $left.Text -join ''
  Right = $right.Text -join ''
  Words = @($words | ForEach-Object {
    [pscustomobject]@{
      Text = $_.Text
      X = $_.BoundingRect.X
      Y = $_.BoundingRect.Y
      Width = $_.BoundingRect.Width
      Height = $_.BoundingRect.Height
    }
  })
} | ConvertTo-Json -Depth 5
