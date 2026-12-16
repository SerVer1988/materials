Attribute VB_Name = "AppSend"
Option Explicit

' ============================================================
' ËÈÑÒÎÂÎÉ ÌÀÒÅÐÈÀË - ìàêðîñû CorelDRAW äëÿ ïðèëîæåíèÿ (îäèí ìîäóëü)
'
' ÏÎÐßÄÎÊ ÐÀÁÎÒÛ
'   1) Çàøëè â íîâûé ôàéë:  ÎòêðûòüÇàêàç  - çàíîñèò â ïðèëîæåíèå âñå ìàòåðèàëû çàêàçà ("íóæíî")
'      è ïîêàçûâàåò, êàêèå ëèñòû è îáðåçêè åñòü â íàëè÷èè, à êàêèõ íåò.
'   2) Ðåæåòå: âàøà ïëàøêà (ìàêðîñ ÎáðàáîòàòüÂûäåëåíèå) ôîðìèðóåò ñòðîêó, îòïðàâëÿåò â Excel è âûçûâàåò
'      ÎòïðàâèòüÑòðîêóÂÏðèëîæåíèå - "âûðåçàíî" óõîäèò â ïðèëîæåíèå ñ ðåàëüíûì ðàçìåðîì îáúåêòîâ.
'   3) Äåòàëü èñïîð÷åíà: ìàêðîñ ÎáðàáîòàòüÁðàê (òà æå ïëàøêà) - óõîäèò òîëüêî â áðàê, äåòàëü âåðí¸òñÿ â çàêàç.
'   4) Çàêàç ãîòîâ:  ÇàêðûòüÇàêàç.   Âñå ïóíêòû îòêðûòèÿ/çàêðûòèÿ â îäíîì îêíå: Ìåíþ.
'   Çàêàç = èìÿ ôàéëà (áåç .cdr), êàòåãîðèþ âíóòðè ôàéëà ìîæíî ìåíÿòü.
'
' Ôîðìàò ïîäïèñè äåòàëè (÷àñòè ÷åðåç "_", íóæíû ïåðâûå 8, äàëüøå ïóòü ê ôàéëó):
'   Íîìåð_Çàêàç÷èê_×òî èìåííî_Ìàòåðèàë_Ðàçìåð äåòàëè_Ðàçìåð ëèñòà_Êîë-âî ëèñòîâ_Äëèíà ðåçà(ìì)_ïóòü ê ôàéëó
'
' ÂÀÆÍÎ: ïåðåä èìïîðòîì óäàëèòå èç ïðîåêòà ñòàðûå ìîäóëè: AppSend, SendOrder, ìàêðîñ çàÿâêè â ÏËÀÍ
' (ÎòïðàâèòüÂÏëàí) è GenerateArtisticOrderText - âñ¸ ýòî òåïåðü â ýòîì ìîäóëå.
' ============================================================

' >>> Êîä äîñòóïà ê ïðèëîæåíèþ (ïîêàçàí â øàïêå ïðèëîæåíèÿ) <<<
Private Const ACCESS_CODE As String = "BOTSAD27"
' >>> Ðèñîâàòü íà ëèñòå áëîê ñ ìàòåðèàëàìè çàêàçà (êàê ðàíüøå GenerateArtisticOrderText) <<<
Private Const DRAW_BLOCK As Boolean = True
' >>> Ñêîëüêî ñåêóíä æäàòü îòâåò ïðèëîæåíèÿ ïðî íàëè÷èå <<<

' >>> Ìèíèìàëüíûé ðàçìåð øðèôòà ïîäïèñåé, êîòîðûå ÷èòàåò ÎòêðûòüÇàêàç (ìåëêèå òåõíè÷åñêèå òåêñòû ïðîïóñêàþòñÿ) <<<
Private Const LABEL_MIN_SIZE As Double = 38

' (íåîáÿçàòåëüíî) Chrome-ïðèëîæåíèå: ID, ÷òîáû ìàêðîñ âûâîäèë åãî íà ïåðåäíèé ïëàí. Ïóñòî = íå îòêðûâàòü.
Private Const CHROME_APP_ID As String = ""
Private Const CHROME_PROFILE As String = "Default"
' Àäðåñ ïðèëîæåíèÿ - òîëüêî äëÿ çàïàñíîãî âàðèàíòà (åñëè îáëàêî íåäîñòóïíî)
Private Const APP_URL As String = "https://server1988.github.io/materials/"

' Äàííûå îáëàêà (òå æå, ÷òî â ïðèëîæåíèè)
Private Const SB_URL As String = "https://yqchdjnlblgmeugqpamu.supabase.co"
Private Const SB_KEY As String = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxY2hkam5sYmxnbWV1Z3FwYW11Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2ODY1NTEsImV4cCI6MjA5MTI2MjU1MX0._wdyti574OjkiJEhciruc1bneaifuzDT9OQwAuUQaM0"

#If VBA7 Then
    Private Declare PtrSafe Function ShellExecute Lib "shell32.dll" Alias "ShellExecuteA" _
        (ByVal hwnd As LongPtr, ByVal lpOperation As String, ByVal lpFile As String, _
         ByVal lpParameters As String, ByVal lpDirectory As String, ByVal nShowCmd As Long) As LongPtr
    Private Declare PtrSafe Sub Sleep Lib "kernel32" (ByVal dwMilliseconds As Long)
#Else
    Private Declare Function ShellExecute Lib "shell32.dll" Alias "ShellExecuteA" _
        (ByVal hwnd As Long, ByVal lpOperation As String, ByVal lpFile As String, _
         ByVal lpParameters As String, ByVal lpDirectory As String, ByVal nShowCmd As Long) As Long
    Private Declare Sub Sleep Lib "kernel32" (ByVal dwMilliseconds As Long)
#End If

' ============================================================
'  ÒÎ×ÊÈ ÂÕÎÄÀ
' ============================================================

Sub Ìåíþ()
    Dim ans As String
    ans = InputBox("×òî ñäåëàòü?" & vbCrLf & vbCrLf & _
        "1 - Îòêðûòü çàêàç (ìàòåðèàëû â ïðèëîæåíèå + íàëè÷èå)" & vbCrLf & _
        "2 - Çàêðûòü çàêàç" & vbCrLf & _
        "3 - Òîëüêî áëîê ìàòåðèàëîâ íà ëèñòå (áåç îòïðàâêè)", "Ëèñòîâîé ìàòåðèàë", "1")
    Select Case Trim(ans)
        Case "1": ÎòêðûòüÇàêàç
        Case "2": ÇàêðûòüÇàêàç
        Case "3": ÁëîêÌàòåðèàëîâ
    End Selectа
End Sub

' 1) Çàøëè â ôàéë: âñå ìàòåðèàëû çàêàçà - â ïðèëîæåíèå ("íóæíî"), è îòâåò: êàêèå ëèñòû åñòü, êàêèõ íåò
Sub ÎòêðûòüÇàêàç()
    Dim key As String, planText As String, errText As String
    Dim msgId As String, reply As String
    Dim cancelled As Boolean

    If ActiveDocument Is Nothing Then
        MsgBox "Íåò îòêðûòîãî äîêóìåíòà!", vbCritical
        Exit Sub
    End If

    key = DocOrderKey()
    If key = "" Then
        MsgBox "Íå óäàëîñü îïðåäåëèòü çàêàç ïî èìåíè ôàéëà.", vbExclamation
        Exit Sub
    End If

    If Not BuildOrderText(key, planText, cancelled) Then
        If Not cancelled Then MsgBox "Íà ëèñòå íå íàéäåíî íè îäíîé ïîäïèñè ñ ìàòåðèàëîì è ðàçìåðîì.", vbExclamation
        Exit Sub
    End If

    If DRAW_BLOCK Then DrawOrderBlock planText

    errText = SendPlanToCloud(key, planText, msgId)
    If errText <> "" Then
        MsgBox "Íå óäàëîñü îòïðàâèòü çàÿâêó â ïðèëîæåíèå:" & vbCrLf & errText, vbExclamation
        Exit Sub
    End If

    reply = WaitReply(msgId)
    If reply = "" Then
        MsgBox "Çàÿâêà îòïðàâëåíà (çàêàç " & key & ")." & vbCrLf & vbCrLf & _
               "Ïðèëîæåíèå íå îòâåòèëî çà " & REPLY_WAIT_SEC & " ñ. Îòêðîéòå åãî (õîòÿ áû íà îäíîì óñòðîéñòâå): " & _
               "ìàòåðèàëû ïîÿâÿòñÿ ñàìè, íàëè÷èå áóäåò âèäíî â «Ïëàí - Çàêóïêà».", vbInformation, "Îòêðûòü çàêàç"
    Else
        MsgBox "Çàêàç: " & key & vbCrLf & vbCrLf & reply, vbInformation, "Íàëè÷èå ìàòåðèàëîâ"
    End If
End Sub

' Òîëüêî áëîê ñ ìàòåðèàëàìè íà ëèñòå (áåç îòïðàâêè)
Sub ÁëîêÌàòåðèàëîâ()
    Dim key As String, planText As String
    Dim cancelled As Boolean
    If ActiveDocument Is Nothing Then Exit Sub
    key = DocOrderKey()
    If Not BuildOrderText(key, planText, cancelled) Then Exit Sub
    DrawOrderBlock planText
End Sub

' 2) Ïðèíÿòü ÃÎÒÎÂÓÞ ñòðîêó èç âàøåãî ìàêðîñà-ïëàøêè è îòïðàâèòü â ïðèëîæåíèå.
'    rawText - òî, ÷òî óæå ôîðìèðóåò âàø ìàêðîñ: Íîìåð_Çàêàç÷èê_Êàòåãîðèÿ_Ìàòåðèàë_Ðàçìåð_Ëèñò_Êîë-âî_Äëèíà ðåçà_ÏóòüÊÔàéëó
'    isBrak = True - óõîäèò òîëüêî â áðàê. Ðàçìåð èçäåëèÿ áåð¸òñÿ èç ñòðîêè (ó âàñ îí óæå ñ÷èòàåòñÿ ïî ðåàëüíûì îáúåêòàì).
Public Sub ÎòïðàâèòüÑòðîêóÂÏðèëîæåíèå(ByVal rawText As String, Optional ByVal isBrak As Boolean = False)
    Dim textContent As String, errText As String, key As String
    Dim parts(8) As String
    Dim filePath As String
    Dim material As String, detail As String, sheet As String, qty As String
    Dim category As String, cutLen As String

    textContent = OneLine(rawText)

    errText = ValidateLabel(textContent, key)
    If errText <> "" Then
        MsgBox "Â ïðèëîæåíèå ÍÅ îòïðàâëåíî - îøèáêà â ñòðîêå:" & vbCrLf & vbCrLf & errText & vbCrLf & vbCrLf & _
               "Íóæíî: Íîìåð_Çàêàç÷èê_×òî èìåííî_Ìàòåðèàë_Ðàçìåð_Ëèñò_Êîë-âî_Äëèíà ðåçà_Ïóòü ê ôàéëó", _
               vbCritical, "Ïðèëîæåíèå: ïðîâåðêà ñòðîêè"
        Exit Sub
    End If
    If Not ParseTextDataApp(textContent, parts, filePath) Then
        MsgBox "Â ïðèëîæåíèå ÍÅ îòïðàâëåíî: íå óäàëîñü ðàçîáðàòü ñòðîêó.", vbCritical, "Ïðèëîæåíèå"
        Exit Sub
    End If

    material = NormSpaces(parts(3))
    detail = Trim(parts(4))
    sheet = Trim(parts(5))
    qty = Trim(parts(6))
    If Not IsNumeric(qty) Or qty = "" Then qty = "1"
    category = Trim(parts(2))
    cutLen = Trim(parts(7))
    If Not IsNumeric(cutLen) Then cutLen = ""

    errText = SendToCloud(material, detail, sheet, qty, key, category, cutLen, "", isBrak)
    If errText = "" Then
        LaunchChromeApp
    Else
        MsgBox "Â ïðèëîæåíèå ÍÅ îòïðàâëåíî:" & vbCrLf & errText, vbExclamation, "Ïðèëîæåíèå"
    End If
End Sub

' 3) Çàêàç ãîòîâ: çàêðûòü
Sub ÇàêðûòüÇàêàç()
    Dim key As String, errText As String
    If ActiveDocument Is Nothing Then Exit Sub
    key = DocOrderKey()
    If key = "" Then
        MsgBox "Íå óäàëîñü îïðåäåëèòü çàêàç ïî èìåíè ôàéëà.", vbExclamation
        Exit Sub
    End If
    If MsgBox("Çàêðûòü çàêàç " & key & "?" & vbCrLf & vbCrLf & "Èòîã (ýêîíîìèÿ èëè ïåðåðàñõîä) ïîïàä¸ò â «Èòîãè».", vbYesNo + vbQuestion, "Çàêðûòü çàêàç") = vbNo Then Exit Sub
    errText = SendCommandToCloud("closeOrder", key)
    If errText <> "" Then MsgBox "Íå óäàëîñü îòïðàâèòü êîìàíäó:" & vbCrLf & errText, vbExclamation
End Sub

' ============================================================
'  ÇÀßÂÊÀ ÏÎ ËÈÑÒÓ: ìàòåðèàëû èç âñåõ ïîäïèñåé
' ============================================================

Private Function DocOrderKey() As String
    ' Çàêàç = èìÿ îòêðûòîãî ôàéëà áåç .cdr
    Dim n As String
    On Error Resume Next
    n = ActiveDocument.Name
    If LCase(Right(n, 4)) = ".cdr" Then n = Left(n, Len(n) - 4)
    DocOrderKey = Trim(n)
End Function

Private Function OneLine(ByVal t As String) As String
    t = Replace(t, vbCrLf, " ")
    t = Replace(t, vbLf, " ")
    t = Replace(t, vbCr, " ")
    OneLine = Trim(t)
End Function

Private Function BuildOrderText(ByVal fileKey As String, ByRef outText As String, ByRef cancelled As Boolean) As Boolean
    ' ×èòàåò âñå êðóïíûå ïîäïèñè íà ñòðàíèöå: ìàòåðèàë + ðàçìåð äåòàëè -> ñòðîêè "Ìàòåðèàë - ëèñò (äåòàëü) - N ëèñòà".
    Dim doc As Document
    Dim oldBlock As ShapeRange
    Dim sh As Shape
    Dim orderNumber As String, customerName As String
    Dim underscorePos As Long
    Dim txtContent As String, cleanText As String
    Dim materialsInfo As String
    Dim complexMat As Variant, simpleMat As Variant
    Dim regEx As Object, matches As Object
    Dim detW As Double, detH As Double
    Dim matchedMaterial As String
    Dim calcResult As String, parsedFormat As String, parsedType As String
    Dim pipePos As Long
    Dim fullKey As String
    Dim msgText As String, minDetSize As String
    Dim itemKeys As New Collection
    Dim itemCounts As New Collection
    Dim itemTypes As New Collection
    Dim currentCount As Long
    Dim i As Long, k As Long
    Dim keyStr As String

    Set doc = ActiveDocument
    Set oldBlock = doc.ActivePage.FindShapes(Name:="Order_Artistic_Text_Block")
    If oldBlock.count > 0 Then oldBlock.Delete

    underscorePos = InStr(fileKey, "_")
    If underscorePos > 0 Then
        orderNumber = Left(fileKey, underscorePos - 1)
        customerName = Mid(fileKey, underscorePos + 1)
    Else
        orderNumber = fileKey
        customerName = "Íå îïðåäåëåí"
    End If

    complexMat = ComplexMaterials()
    simpleMat = SimpleMaterials()

    Set regEx = CreateObject("VBScript.RegExp")
    regEx.Pattern = "(\d+)[\s]*[xõXÕ\*][\s]*(\d+)"
    regEx.IgnoreCase = True
    regEx.Global = True

    For Each sh In doc.ActivePage.FindShapes(Type:=cdrTextShape)
        If sh.Text.Story.Length > 0 Then
            If sh.Text.Story.Characters(1).Size > LABEL_MIN_SIZE Then
                txtContent = Trim(sh.Text.Story.Text)

                ' ïðîïóñêàåì ñàì áëîê çàêàçà
                If InStr(1, txtContent, "Íîìåð çàêàçà:", vbTextCompare) = 0 And _
                   InStr(1, txtContent, "Çàêàç÷èê:", vbTextCompare) = 0 And _
                   InStr(1, txtContent, "Ìàòåðèàë:", vbTextCompare) = 0 Then

                    cleanText = Replace(txtContent, vbCrLf, " ")
                    cleanText = Replace(cleanText, vbCr, " ")
                    cleanText = Replace(cleanText, vbLf, " ")
                    Do While InStr(cleanText, "  ") > 0
                        cleanText = Replace(cleanText, "  ", " ")
                    Loop
                    cleanText = Trim(cleanText)

                    detW = 0: detH = 0
                    If regEx.Test(cleanText) Then
                        Set matches = regEx.Execute(cleanText)
                        detW = CDbl(matches(0).SubMatches(0))
                        detH = CDbl(matches(0).SubMatches(1))
                    End If

                    If detW > 0 And detH > 0 Then
                        matchedMaterial = ""
                        For i = LBound(complexMat) To UBound(complexMat)
                            If InStr(1, cleanText, complexMat(i), vbTextCompare) > 0 Then
                                matchedMaterial = complexMat(i)
                                Exit For
                            End If
                        Next i
                        If matchedMaterial = "" Then
                            For i = LBound(simpleMat) To UBound(simpleMat)
                                If InStr(1, cleanText, simpleMat(i), vbTextCompare) > 0 Then
                                    matchedMaterial = simpleMat(i)
                                    Exit For
                                End If
                            Next i
                        End If
                        matchedMaterial = AcrylDefault(matchedMaterial)

                        If matchedMaterial <> "" Then
                            calcResult = ProcessMaterialOutput(matchedMaterial, detW, detH)

                            ' äåòàëü íå ïîìåùàåòñÿ íè â îäèí ôîðìàò ëèñòà
                            If Left(calcResult, 6) = "ERROR:" Then
                                If detW <= detH Then
                                    minDetSize = detW & "x" & detH
                                Else
                                    minDetSize = detH & "x" & detW
                                End If
                                msgText = "Âíèìàíèå! Äåòàëü èç ìàòåðèàëà '" & matchedMaterial & "' ðàçìåðîì " & minDetSize & " ìì " & _
                                          "íå ïîìåùàåòñÿ íè â îäèí ñòàíäàðòíûé ôîðìàò ëèñòà." & vbCrLf & vbCrLf & "Âñ¸ ðàâíî ïðîäîëæèòü?"
                                If MsgBox(msgText, vbYesNo + vbExclamation, "Ïðåâûøåíèå ôîðìàòà ëèñòà") = vbNo Then
                                    cancelled = True
                                    BuildOrderText = False
                                    Exit Function
                                End If
                                calcResult = Mid(calcResult, 7)
                            End If

                            pipePos = InStr(calcResult, "|")
                            parsedFormat = Left(calcResult, pipePos - 1)
                            parsedType = Mid(calcResult, pipePos + 1)
                            fullKey = matchedMaterial & " - " & parsedFormat

                            On Error Resume Next
                            itemKeys.Add fullKey, fullKey
                            If Err.Number = 0 Then
                                itemCounts.Add 1, fullKey
                                itemTypes.Add parsedType, fullKey
                            Else
                                currentCount = itemCounts(fullKey)
                                itemCounts.Remove fullKey
                                itemCounts.Add currentCount + 1, fullKey
                            End If
                            Err.Clear
                            On Error GoTo 0
                        End If
                    End If
                End If
            End If
        End If
    Next sh

    If itemKeys.count = 0 Then
        BuildOrderText = False
        Exit Function
    End If

    For k = 1 To itemKeys.count
        keyStr = itemKeys(k)
        materialsInfo = materialsInfo & keyStr & " - " & itemCounts(keyStr) & " " & itemTypes(keyStr) & vbCrLf
    Next k

    outText = "Íîìåð çàêàçà: " & orderNumber & vbCrLf & _
              "Çàêàç÷èê: " & customerName & vbCrLf & _
              "Ìàòåðèàë: " & vbCrLf & materialsInfo
    BuildOrderText = True
End Function

Private Sub DrawOrderBlock(ByVal txt As String)
    ' Áëîê "Ôèãóðíûé òåêñò" ñ çàÿâêîé â öåíòðå ñòðàíèöû (êàê ðàíüøå äåëàë GenerateArtisticOrderText)
    Dim doc As Document
    Dim art As Shape
    Set doc = ActiveDocument
    doc.BeginCommandGroup "Áëîê ìàòåðèàëîâ çàêàçà"
    Set art = doc.ActivePage.ActiveLayer.CreateArtisticText(0, 0, txt)
    art.Name = "Order_Artistic_Text_Block"
    art.Text.FontProperties.Name = "Arial"
    art.Text.FontProperties.Size = 14
    art.SetPosition doc.ActivePage.centerX - (art.SizeWidth / 2), doc.ActivePage.centerY - (art.SizeHeight / 2)
    doc.EndCommandGroup
End Sub

Private Function AcrylDefault(ByVal m As String) As String
    ' Àêðèë áåç öâåòà = ìîëî÷íûé
    Select Case m
        Case "Àêðèë 3 ìì": m = "Àêðèë 3 ìì (ìîë.)"
        Case "Àêðèë 5 ìì": m = "Àêðèë 5 ìì (ìîë.)"
        Case "Àêðèë 8 ìì": m = "Àêðèë 8 ìì (ìîë.)"
        Case "Àêðèë 10 ìì": m = "Àêðèë 10 ìì (ìîë.)"
    End Select
    AcrylDefault = m
End Function

' --- Ïîäáîð ëèñòà: ìåíüøèé èç ïîäõîäÿùèõ; äåòàëü >= 75% ïëîùàäè ëèñòà = öåëûé ëèñò (ñ ðàçìåðîì äåòàëè â ñêîáêàõ) ---
Private Function ProcessMaterialOutput(matName As String, dW As Double, dH As Double) As String
    Dim itemMin As Double, itemMax As Double
    Dim sheets As Variant
    Dim bestW As Double, bestH As Double
    Dim minSheetArea As Double
    Dim i As Long
    Dim sMin As Double, sMax As Double
    Dim isFit As Boolean
    Dim currentArea As Double
    Dim nativeSizeStr As String
    Dim itemArea As Double, sheetArea As Double, ratio As Double

    If dW <= dH Then
        itemMin = dW: itemMax = dH
    Else
        itemMin = dH: itemMax = dW
    End If

    ' Áàçà ñòàíäàðòíûõ ëèñòîâ (ìåíüøàÿ ñòîðîíà, áîëüøàÿ ñòîðîíà)
    sheets = Array( _
        Array(1220, 2440), Array(2050, 3050), Array(1500, 2440), _
        Array(1500, 4000), Array(1220, 4000), Array(1500, 5000), _
        Array(600, 1200), Array(2070, 2750), Array(1250, 2050), _
        Array(615, 1240), Array(900, 1220), Array(1500, 1500))
    minSheetArea = 999999999

    For i = LBound(sheets) To UBound(sheets)
        sMin = sheets(i)(0): sMax = sheets(i)(1)
        isFit = False
        If InStr(1, matName, "ÏÝÒ", vbTextCompare) > 0 Then
            If sMin = 1250 And sMax = 2050 Then isFit = True
        Else
            If InStr(1, matName, "ÀÊÏ", vbTextCompare) > 0 And (sMin = 1220 And sMax = 2440 Or sMin = 1500 And sMax = 4000 Or sMin = 1220 And sMax = 4000 Or sMin = 1500 And sMax = 5000) Then isFit = True
            If InStr(1, matName, "Àêðèë", vbTextCompare) > 0 And (sMin = 1220 And sMax = 2440 Or sMin = 2050 And sMax = 3050) Then isFit = True
            If InStr(1, matName, "ÏÂÕ", vbTextCompare) > 0 And (sMin = 1220 And sMax = 2440 Or sMin = 2050 And sMax = 3050) Then isFit = True
            If InStr(1, matName, "Ôàíåðà", vbTextCompare) > 0 And (sMin = 1220 And sMax = 2440 Or sMin = 1500 And sMax = 2440 Or sMin = 1500 And sMax = 1500) Then isFit = True
            If InStr(1, matName, "Ïîëèê-íàò", vbTextCompare) > 0 And (sMin = 2050 And sMax = 3050) Then isFit = True
            If InStr(1, matName, "ÀÁÑ", vbTextCompare) > 0 And (sMin = 600 And sMax = 1200 Or sMin = 615 And sMax = 1240 Or sMin = 900 And sMax = 1220) Then isFit = True
            If InStr(1, matName, "ÄÑÏ", vbTextCompare) > 0 And (sMin = 2070 And sMax = 2750) Then isFit = True
        End If
        ' ìàòåðèàë áåç ñâîåé òàáëèöû ëèñòîâ - ïîäõîäèò ëþáîé ëèñò
        If isFit = False And InStr(1, matName, "ÏÝÒ", vbTextCompare) = 0 And InStr(1, matName, "ÀÊÏ", vbTextCompare) = 0 And _
           InStr(1, matName, "Àêðèë", vbTextCompare) = 0 And InStr(1, matName, "ÏÂÕ", vbTextCompare) = 0 And _
           InStr(1, matName, "Ôàíåðà", vbTextCompare) = 0 And InStr(1, matName, "Ïîëèê-íàò", vbTextCompare) = 0 And _
           InStr(1, matName, "ÀÁÑ", vbTextCompare) = 0 And InStr(1, matName, "ÄÑÏ", vbTextCompare) = 0 Then
            isFit = True
        End If

        If isFit Then
            If itemMin <= sMin And itemMax <= sMax Then
                currentArea = sMax * sMin
                If i = 0 And InStr(1, matName, "ÏÝÒ", vbTextCompare) = 0 Then
                    bestW = sMax: bestH = sMin
                    Exit For
                ElseIf currentArea < minSheetArea Then
                    minSheetArea = currentArea
                    bestW = sMax: bestH = sMin
                End If
            End If
        End If
    Next i

    nativeSizeStr = CStr(CLng(itemMin)) & "x" & CStr(CLng(itemMax)) & " ìì"
    If bestW = 0 Then
        ProcessMaterialOutput = "ERROR:" & nativeSizeStr & "|øò"
        Exit Function
    End If

    itemArea = itemMin * itemMax
    sheetArea = bestW * bestH
    ratio = itemArea / sheetArea
    If ratio >= 0.75 Then
        ProcessMaterialOutput = CStr(CLng(bestH)) & "õ" & CStr(CLng(bestW)) & " ìì (" & CStr(CLng(itemMin)) & "õ" & CStr(CLng(itemMax)) & ")|ëèñòà"
    Else
        ProcessMaterialOutput = nativeSizeStr & "|øò"
    End If
End Function

' ============================================================
'  ÑÏÈÑÎÊ ÌÀÒÅÐÈÀËÎÂ (îäíî ìåñòî äëÿ âñåãî ìîäóëÿ)
' ============================================================

Private Function ComplexMaterials() As Variant
    ComplexMaterials = Array( _
        "ÏÂÕ 3 ìì (÷¸ð.)", "ÏÂÕ 5 ìì (÷¸ð.)", "ÀÊÏ 3 ìì (èñê.ñåð.)", _
        "Àêðèë 2 ìì (ìîë.)", "Àêðèë 2 ìì (ïðî.)", "Àêðèë 3 ìì (ìîë.)", "Àêðèë 3 ìì (ïðî.)", _
        "Àêðèë 5 ìì (ìîë.)", "Àêðèë 5 ìì (ïðî.)", "Àêðèë 8 ìì (ïðî.)", "Àêðèë 8 ìì (ìîë.)", _
        "Àêðèë 10 ìì (ìîë.)", "Àêðèë 10 ìì (ïðî.)", "Àêðèë 3 ìì (ãîë.)", _
        "Àêðèë 3 ìì (æ¸ë.)", "Àêðèë 3 ìì (çåë.)", "Àêðèë 3 ìì (êðà.)", "Àêðèë 3 ìì (îðà.)", _
        "Àêðèë 3 ìì (ðîç.)", "Àêðèë 3 ìì (ñèí.)", "Àêðèë 3 ìì (çåð.)", "Àêðèë 3 ìì (÷¸ð.)", _
        "Àêðèë 5 ìì (÷¸ð.)", "ÀÊÏ 3 ìì (äåð.)", "ÀÊÏ 3 ìì (çîë.)", "ÀÊÏ 3 ìì (êîð.)", _
        "ÀÊÏ 3 ìì (êðà.)", "ÀÊÏ 3 ìì (ñåð.)", "ÀÊÏ 3 ìì (ñåðû.)", "ÀÊÏ 3 ìì (÷¸ð.)", _
        "ÀÁÑ 1 ìì (çåð.)", "ÀÁÑ 1 ìì (çîë.)", "ÀÁÑ 1 ìì (áðîí.)", _
        "ÀÁÑ 1 ìì (ñåðå.)", "ÀÁÑ 1 ìì (ö.çîë.)", "ÀÁÑ 1 ìì (ö.ñåð.)")
End Function

Private Function SimpleMaterials() As Variant
    SimpleMaterials = Array( _
        "Ïîëèê-íàò 3 ìì", "Ïîëèê-íàò 4 ìì", "Ïîëèê-íàò 5 ìì", "Ïîëèê-íàò 6 ìì", _
        "ÏÝÒ 0,3 ìì", "ÏÝÒ 0,7 ìì", "ÏÝÒ 1 ìì", "ÏÝÒ 2 ìì", "ÏÝÒ 3 ìì", _
        "Ôàíåðà 3 ìì", "Ôàíåðà 4 ìì", "Ôàíåðà 6 ìì", "Ôàíåðà 10 ìì", _
        "ÌÄÔ 8 ìì", "ÌÄÔ 10 ìì", "ÌÄÔ 16 ìì", "ÌÄÔ 25 ìì", "ÌÄÔ 50 ìì", "ÄÑÏ 16 ìì", _
        "ÏÂÕ 1 ìì", "ÏÂÕ 2 ìì", "ÏÂÕ 3 ìì", "ÏÂÕ 5 ìì", "ÏÂÕ 8 ìì", "ÏÂÕ 10 ìì", _
        "Àêðèë 3 ìì", "Àêðèë 5 ìì", "Àêðèë 8 ìì", "Àêðèë 10 ìì", _
        "ÀÊÏ 3 ìì", "ÀÊÏ 4 ìì", "ÀÁÑ 1 ìì", "Àëëþìèíèé", "Æåñòü")
End Function

Private Function IsKnownMaterial(ByVal m As String) As Boolean
    Dim lst As Variant
    Dim i As Long
    lst = ComplexMaterials()
    For i = LBound(lst) To UBound(lst)
        If StrComp(lst(i), m, vbTextCompare) = 0 Then
            IsKnownMaterial = True
            Exit Function
        End If
    Next i
    lst = SimpleMaterials()
    For i = LBound(lst) To UBound(lst)
        If StrComp(lst(i), m, vbTextCompare) = 0 Then
            IsKnownMaterial = True
            Exit Function
        End If
    Next i
End Function

' ============================================================
'  ÎÁËÀÊÎ
' ============================================================

Private Function SendToCloud(material As String, detail As String, sheet As String, qty As String, note As String, category As String, cutLen As String, detLabel As String, isBrak As Boolean) As String
    ' Êëàä¸ò äàííûå ðàñõîäà â ñòðîêó "<êîä>::inbox". Âîçâðàùàåò "" ïðè óñïåõå èëè òåêñò îøèáêè.
    Dim stamp As String, payload As String

    stamp = NowStamp()
    payload = "{""id"":""" & NewUid() & """," & _
              """t"":""" & stamp & """," & _
              """mat"":""" & JsonStr(material) & """," & _
              """det"":""" & JsonStr(detail) & """," & _
              """sheet"":""" & JsonStr(sheet) & """," & _
              """qty"":" & CLng(Val(qty)) & "," & _
              """note"":""" & JsonStr(note) & """," & _
              """order"":""" & JsonStr(note) & """," & _
              """cat"":""" & JsonStr(category) & """," & _
              """cut"":""" & JsonStr(cutLen) & """," & _
              """detLabel"":""" & JsonStr(detLabel) & """"
    If isBrak Then payload = payload & ",""brak"":1"
    payload = payload & "}"

    SendToCloud = PostRow(ACCESS_CODE & "::inbox", payload, stamp)
End Function

Private Function QueueCommand(ByVal payloadJson As String) As String
    On Error GoTo EH

    Dim fso As Object
    Dim shell As Object
    Dim tempPath As String
    Dim psPath As String
    Dim logPath As String
    Dim ts As Object
    Dim ps As String
    Dim cmd As String

    Set fso = CreateObject("Scripting.FileSystemObject")
    Set shell = CreateObject("WScript.Shell")

    tempPath = fso.BuildPath( _
        fso.GetSpecialFolder(2).Path, _
        "materials_queue_test.json")

    Set ts = fso.CreateTextFile(tempPath, True, False)
    ts.Write payloadJson
    ts.Close

    psPath = fso.BuildPath( _
        fso.GetSpecialFolder(2).Path, _
        "materials_queue_test.ps1")

    logPath = fso.BuildPath( _
        fso.GetSpecialFolder(2).Path, _
        "materials_queue_test.log")

    ps = ""
    ps = ps & "$ErrorActionPreference='Stop'" & vbCrLf
    ps = ps & "$url='" & SB_URL & "/rest/v1/command_queue'" & vbCrLf
    ps = ps & "$key='" & SB_KEY & "'" & vbCrLf
    ps = ps & "$body=Get-Content -Raw -LiteralPath '" & Replace(tempPath, "'", "''") & "'" & vbCrLf
    ps = ps & "$headers=@{'apikey'=$key;'Authorization'=('Bearer '+$key);'Content-Type'='application/json';'Prefer'='return=minimal'}" & vbCrLf
    ps = ps & "try {" & vbCrLf
    ps = ps & "  Invoke-RestMethod -Uri $url -Method Post -Headers $headers -Body $body | Out-Null" & vbCrLf
    ps = ps & "  'OK' | Out-File -FilePath '" & Replace(logPath, "'", "''") & "' -Encoding utf8" & vbCrLf
    ps = ps & "} catch {" & vbCrLf
    ps = ps & "  $_ | Out-File -FilePath '" & Replace(logPath, "'", "''") & "' -Encoding utf8" & vbCrLf
    ps = ps & "}" & vbCrLf

    Set ts = fso.CreateTextFile(psPath, True, False)
    ts.Write ps
    ts.Close

    cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " & _
          """" & psPath & """"

    shell.Run cmd, 0, False

    QueueCommand = ""
    Exit Function

EH:
    QueueCommand = "Ошибка очереди: " & Err.Description
End Function

EH:
    QueueCommand = "Ошибка очереди: " & Err.Description
End Function

Private Function SendPlanToCloud(orderKey As String, planText As String, ByRef msgId As String) As String
    Dim stamp As String
    Dim payload As String

    stamp = NowStamp()
    msgId = NewUid()

    payload = "{""command_id"":""" & JsonStr(msgId) & """," & _
              """device_id"":""" & JsonStr(Environ$("COMPUTERNAME")) & """," & _
              """action"":""sendOrder""," & _
              """order_key"":""" & JsonStr(orderKey) & """," & _
              """payload"":{""order"":""" & JsonStr(orderKey) & """," & _
              """text"":""" & JsonStr(planText) & """}}"

    SendPlanToCloud = QueueCommand(payload)
End Function

Private Function SendCommandToCloud(action As String, orderKey As String) As String
    Dim msgId As String
    Dim payload As String

    msgId = NewUid()

    payload = "{""command_id"":""" & JsonStr(msgId) & """," & _
              """device_id"":""" & JsonStr(Environ$("COMPUTERNAME")) & """," & _
              """action"":""" & JsonStr(action) & """," & _
              """order_key"":""" & JsonStr(orderKey) & """," & _
              """payload"":{""order"":""" & JsonStr(orderKey) & """}}"

    SendCommandToCloud = QueueCommand(payload)
End Function

Private Function PostRow(rowId As String, payloadJson As String, stamp As String) As String
    ' Çàïèñûâàåò (èëè îáíîâëÿåò) ñòðîêó òàáëèöû material_data. Âîçâðàùàåò "" ïðè óñïåõå èëè òåêñò îøèáêè.
    On Error GoTo EH

    Dim http As Object
    Dim body As String

    body = "{""id"":""" & JsonStr(rowId) & """,""payload"":" & payloadJson & ",""updated_at"":""" & stamp & """}"

    Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    http.setTimeouts 5000, 5000, 10000, 10000
    http.Open "POST", SB_URL & "/rest/v1/material_data", False
    http.setRequestHeader "apikey", SB_KEY
    http.setRequestHeader "Authorization", "Bearer " & SB_KEY
    http.setRequestHeader "Content-Type", "application/json"
    http.setRequestHeader "Prefer", "resolution=merge-duplicates,return=minimal"
    http.send body

    If http.Status >= 200 And http.Status < 300 Then
        PostRow = ""
    Else
        PostRow = "HTTP " & http.Status & ": " & Left(http.responseText, 150)
    End If
    Exit Function

EH:
    PostRow = "íåò ñâÿçè ñ îáëàêîì (" & Err.description & ")"
End Function

Private Function HttpGet(url As String) As String
    On Error GoTo EH
    Dim http As Object
    Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    http.setTimeouts 5000, 5000, 8000, 8000
    http.Open "GET", url, False
    http.setRequestHeader "apikey", SB_KEY
    http.setRequestHeader "Authorization", "Bearer " & SB_KEY
    http.send
    If http.Status >= 200 And http.Status < 300 Then HttpGet = http.responseText
    Exit Function
EH:
    HttpGet = ""
End Function

Private Function WaitReply(ByVal msgId As String) As String
    ' Æä¸ò îòâåò ïðèëîæåíèÿ (ñòðîêà "<êîä>::reply") ñ òåì æå íîìåðîì ñîîáùåíèÿ; âîçâðàùàåò òåêñò èëè ""
    Dim i As Long
    Dim resp As String
    For i = 1 To REPLY_WAIT_SEC
        Sleep 1000
        DoEvents
        resp = HttpGet(SB_URL & "/rest/v1/material_data?id=eq." & UrlEncodeUtf8(ACCESS_CODE & "::reply") & "&select=payload")
        If InStr(resp, """id"":""" & msgId & """") > 0 Then
            WaitReply = JsonGetString(resp, "text")
            Exit Function
        End If
    Next i
End Function

Private Function JsonGetString(ByVal json As String, ByVal key As String) As String
    ' Çíà÷åíèå ñòðîêîâîãî ïîëÿ èç JSON-îòâåòà (ñ ðàçáîðîì \n, \" è \uXXXX)
    Dim p As Long, i As Long
    Dim c As String, res As String, hexv As String
    p = InStr(json, """" & key & """:""")
    If p = 0 Then Exit Function
    i = p + Len(key) + 4
    Do While i <= Len(json)
        c = Mid$(json, i, 1)
        If c = "\" Then
            i = i + 1
            c = Mid$(json, i, 1)
            Select Case c
                Case "n": res = res & vbCrLf
                Case "t": res = res & " "
                Case "u"
                    hexv = Mid$(json, i + 1, 4)
                    res = res & ChrW$(CLng("&H" & hexv & "&"))
                    i = i + 4
                Case Else: res = res & c
            End Select
        ElseIf c = """" Then
            Exit Do
        Else
            res = res & c
        End If
        i = i + 1
    Loop
    JsonGetString = res
End Function

Private Function NowStamp() As String
    NowStamp = Format(Now, "yyyy-mm-dd") & "T" & Format(Now, "hh:nn:ss")   ' ìåñòíîå âðåìÿ ýòîãî êîìïüþòåðà
End Function

Private Function NewUid() As String
    NewUid = Format(Now, "yyyymmddhhnnss") & Format(Int((Timer - Int(Timer)) * 1000), "000")
End Function

Private Sub LaunchChromeApp()
    ' Âûâîäèò óñòàíîâëåííîå ïðèëîæåíèå Chrome íà ïåðåäíèé ïëàí (åñëè óêàçàí CHROME_APP_ID)
    If CHROME_APP_ID = "" Then Exit Sub
    On Error Resume Next

    Dim proxy As String
    Dim candidates As Variant
    Dim i As Long

    candidates = Array( _
        Environ("ProgramFiles") & "\Google\Chrome\Application\chrome_proxy.exe", _
        Environ("ProgramFiles(x86)") & "\Google\Chrome\Application\chrome_proxy.exe", _
        Environ("LocalAppData") & "\Google\Chrome\Application\chrome_proxy.exe")

    For i = 0 To UBound(candidates)
        If Dir(candidates(i)) <> "" Then
            proxy = candidates(i)
            Exit For
        End If
    Next i

    If proxy = "" Then Exit Sub
    Shell """" & proxy & """ --profile-directory=""" & CHROME_PROFILE & """ --app-id=" & CHROME_APP_ID, vbNormalFocus
End Sub

Private Sub OpenInBrowser(material As String, detail As String, sheet As String, qty As String, note As String)
    ' Çàïàñíîé âàðèàíò: îòêðûòü ïðèëîæåíèå â áðàóçåðå ñî ññûëêîé, â êîòîðîé çàøèòû äàííûå
    Dim url As String
    url = APP_URL & "?add=expense" & _
          "&mat=" & UrlEncodeUtf8(material) & _
          "&det=" & UrlEncodeUtf8(detail) & _
          "&qty=" & UrlEncodeUtf8(qty)
    If sheet <> "" Then url = url & "&sheet=" & UrlEncodeUtf8(sheet)
    If note <> "" Then url = url & "&note=" & UrlEncodeUtf8(note) & "&order=" & UrlEncodeUtf8(note)
    If ShellExecute(0, "open", url, vbNullString, vbNullString, 1) <= 32 Then
        MsgBox "Íå óäàëîñü îòêðûòü ïðèëîæåíèå ïî àäðåñó:" & vbCrLf & APP_URL, vbCritical
    End If
End Sub

Private Function OrderKeyFromPath(ByVal filePath As String) As String
    ' Èìÿ ôàéëà èç ïóòè áåç ðàñøèðåíèÿ: Îêòÿáðü 2026\14.10.2026\9-10-53_ÖÇÍ Îõîòñê_Ïîñòåðû.cdr -> 9-10-53_ÖÇÍ Îõîòñê_Ïîñòåðû
    Dim p As Long
    filePath = Trim(filePath)
    If filePath = "" Then Exit Function
    p = InStrRev(filePath, "\")
    If p > 0 Then filePath = Mid(filePath, p + 1)
    p = InStrRev(filePath, "/")
    If p > 0 Then filePath = Mid(filePath, p + 1)
    If LCase(Right(filePath, 4)) = ".cdr" Then filePath = Left(filePath, Len(filePath) - 4)
    OrderKeyFromPath = Trim(filePath)
End Function

Private Function ParseTextDataApp(ByVal textContent As String, ByRef parts() As String, ByRef filePath As String) As Boolean
    ' Òåêñò äåëèòñÿ ïî "_", ïîñëå 8-ãî ïîä÷¸ðêèâàíèÿ èä¸ò ïóòü ê ôàéëó
    Dim underscoreCount As Integer
    Dim i As Long
    Dim cutPos As Long
    Dim firstPart As String
    Dim arr As Variant
    Dim k As Integer

    textContent = Trim(textContent)
    For i = 1 To Len(textContent)
        If Mid(textContent, i, 1) = "_" Then
            underscoreCount = underscoreCount + 1
            If underscoreCount = 8 Then
                cutPos = i
                Exit For
            End If
        End If
    Next i
    If underscoreCount < 8 Then Exit Function

    firstPart = Left(textContent, cutPos - 1)
    arr = Split(firstPart, "_")
    If UBound(arr) < 7 Then Exit Function

    For k = 0 To 7
        parts(k) = CStr(arr(k))
    Next k
    filePath = Mid(textContent, cutPos + 1)
    ParseTextDataApp = True
End Function

Private Function JsonStr(ByVal s As String) As String
    ' Ñòðîêà äëÿ JSON: êèðèëëèöà è ïðî÷åå íå-ASCII çàïèñûâàåòñÿ êàê \uXXXX (áåç ïðîáëåì ñ êîäèðîâêîé)
    Dim i As Long
    Dim c As Long
    Dim result As String

    For i = 1 To Len(s)
        c = AscW(Mid$(s, i, 1))
        If c < 0 Then c = c + 65536
        Select Case c
            Case 34
                result = result & "\"""
            Case 92
                result = result & "\\"
            Case 32 To 126
                result = result & ChrW$(c)
            Case Else
                result = result & "\u" & Right$("0000" & Hex$(c), 4)
        End Select
    Next i

    JsonStr = result
End Function

Private Function UrlEncodeUtf8(ByVal s As String) As String
    ' Êîäèðîâàíèå â %XX (UTF-8)
    Dim i As Long
    Dim c As Long
    Dim result As String

    For i = 1 To Len(s)
        c = AscW(Mid$(s, i, 1))
        If c < 0 Then c = c + 65536
        Select Case c
            Case 48 To 57, 65 To 90, 97 To 122, 45, 46, 95, 126
                result = result & ChrW$(c)
            Case Is < 128
                result = result & "%" & Right$("0" & Hex$(c), 2)
            Case Is < 2048
                result = result & "%" & Hex$(192 Or (c \ 64)) & "%" & Hex$(128 Or (c And 63))
            Case Else
                result = result & "%" & Hex$(224 Or (c \ 4096)) & _
                                  "%" & Hex$(128 Or ((c \ 64) And 63)) & _
                                  "%" & Hex$(128 Or (c And 63))
        End Select
    Next i

    UrlEncodeUtf8 = result
End Function

' ============================================================
'  ÏÐÎÂÅÐÊÀ ÏÎÄÏÈÑÈ ÄÅÒÀËÈ
' ============================================================

' Âîçâðàùàåò "" åñëè âñ¸ âåðíî, èíà÷å - ïîíÿòíîå îïèñàíèå îøèáêè. key = èìÿ ôàéëà (çàêàç)
Private Function ValidateLabel(ByVal t As String, ByRef key As String) As String
    Dim n As Long
    Dim i As Long
    Dim cutPos As Long
    Dim arr As Variant
    Dim re As Object
    Dim m As String

    t = Trim(t)
    For i = 1 To Len(t)
        If Mid(t, i, 1) = "_" Then
            n = n + 1
            If n = 8 Then
                cutPos = i
                Exit For
            End If
        End If
    Next i
    If n < 8 Then
        ValidateLabel = "Â òåêñòå òîëüêî " & n & " ñèìâîëîâ ""_"", à íóæíî íå ìåíüøå 8 (ïîñëå äëèíû ðåçà èä¸ò ïóòü ê ôàéëó)."
        Exit Function
    End If

    arr = Split(Left(t, cutPos - 1), "_")
    If UBound(arr) < 7 Then
        ValidateLabel = "Íå óäàëîñü ðàçäåëèòü ïîäïèñü íà ÷àñòè."
        Exit Function
    End If

    Set re = CreateObject("VBScript.RegExp")
    re.IgnoreCase = True

    ' 1. Íîìåð çàêàçà
    re.Pattern = "^\d{1,2}-\d{2}-\d{1,4}$"
    If Not re.Test(Trim(arr(0))) Then
        ValidateLabel = "1-ÿ ÷àñòü (íîìåð çàêàçà) äîëæíà áûòü âèäà 9-10-53, à çäåñü: """ & Trim(arr(0)) & """."
        Exit Function
    End If
    ' 2. Çàêàç÷èê, 3. ×òî èìåííî
    If Trim(arr(1)) = "" Then
        ValidateLabel = "2-ÿ ÷àñòü (çàêàç÷èê) ïóñòàÿ."
        Exit Function
    End If
    If Trim(arr(2)) = "" Then
        ValidateLabel = "3-ÿ ÷àñòü (÷òî èìåííî) ïóñòàÿ."
        Exit Function
    End If
    ' 4. Ìàòåðèàë
    m = NormSpaces(CStr(arr(3)))
    If Not IsKnownMaterial(m) Then
        ValidateLabel = "4-ÿ ÷àñòü (ìàòåðèàë) """ & m & """ íå íàéäåíà â ñïèñêå ìàòåðèàëîâ." & vbCrLf & _
                        "Ïðîâåðüòå íàçâàíèå (íàïðèìåð, ""ÏÂÕ 3 ìì"" èëè ""Àêðèë 3 ìì (ìîë.)"")."
        Exit Function
    End If
    ' 5. Ðàçìåð äåòàëè (îáÿçàòåëåí)
    re.Pattern = "^(\d{2,5})\s*[xõXÕ\xD7\*]\s*(\d{2,5})$"
    If Not re.Test(Trim(arr(4))) Then
        ValidateLabel = "5-ÿ ÷àñòü (ðàçìåð äåòàëè) äîëæíà áûòü âèäà 1194õ2285, à çäåñü: """ & Trim(arr(4)) & """."
        Exit Function
    End If
    ' 6. Ðàçìåð ëèñòà (ìîæíî ïóñòî)
    If Trim(arr(5)) <> "" Then
        If Not re.Test(Trim(arr(5))) Then
            ValidateLabel = "6-ÿ ÷àñòü (ðàçìåð ëèñòà) äîëæíà áûòü ïóñòîé èëè âèäà 1220õ2440, à çäåñü: """ & Trim(arr(5)) & """."
            Exit Function
        End If
    End If
    ' 7. Êîëè÷åñòâî ëèñòîâ (ìîæíî ïóñòî)
    If Trim(arr(6)) <> "" Then
        re.Pattern = "^\d{1,3}$"
        If Not re.Test(Trim(arr(6))) Then
            ValidateLabel = "7-ÿ ÷àñòü (êîë-âî ëèñòîâ) äîëæíà áûòü ïóñòîé èëè öåëûì ÷èñëîì, à çäåñü: """ & Trim(arr(6)) & """."
            Exit Function
        End If
        If CLng(Trim(arr(6))) < 1 Then
            ValidateLabel = "7-ÿ ÷àñòü (êîë-âî ëèñòîâ) äîëæíà áûòü íå ìåíüøå 1."
            Exit Function
        End If
    End If

    ' 8. Äëèíà ðåçà (ìîæíî ïóñòî, ÷èñëî â ìì)
    If Trim(arr(7)) <> "" Then
        If Not IsNumeric(Trim(arr(7))) Then
            ValidateLabel = "8-ÿ ÷àñòü (äëèíà ðåçà) äîëæíà áûòü ïóñòîé èëè ÷èñëîì â ìì, à çäåñü: """ & Trim(arr(7)) & """."
            Exit Function
        End If
    End If

    ' Êëþ÷ çàêàçà = èìÿ ôàéëà èç ïóòè â êîíöå ïîäïèñè (áåç ðàñøèðåíèÿ .cdr)
    Dim fileBase As String
    Dim p As Long
    fileBase = Trim(Mid(t, cutPos + 1))
    p = InStrRev(fileBase, "\")
    If p > 0 Then fileBase = Mid(fileBase, p + 1)
    p = InStrRev(fileBase, "/")
    If p > 0 Then fileBase = Mid(fileBase, p + 1)
    If LCase(Right(fileBase, 4)) = ".cdr" Then fileBase = Left(fileBase, Len(fileBase) - 4)
    fileBase = Trim(fileBase)
    If fileBase = "" Then
        ValidateLabel = "Â êîíöå ïîäïèñè íå íàéäåí ïóòü ê ôàéëó (ïîñëå 8-ãî ""_"")."
        Exit Function
    End If
    If LCase(Split(fileBase, "_")(0)) <> LCase(Trim(arr(0))) Then
        ValidateLabel = "Íîìåð çàêàçà â ïîäïèñè (" & Trim(arr(0)) & ") íå ñîâïàäàåò ñ íîìåðîì â èìåíè ôàéëà (" & Split(fileBase, "_")(0) & ")."
        Exit Function
    End If
    key = fileBase
    ValidateLabel = ""
End Function

Private Function NormSpaces(ByVal s As String) As String
    s = Trim(s)
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    NormSpaces = s
End Function

