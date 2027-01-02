import { simpleDu, simpleSie } from "@/lib/i18n-simple";

/**
 * Abweichende Fassungen je Anrede (lib/address.ts). Ausgangstexte duzen Auftraggeber und Helfer und siezen Eltern; hier steht
 * jeweils nur, was sich mit der anderen Anrede ändert.
 *
 * KEYS_*: Texte der Oberfläche, nach Schlüssel. MESSAGES_*: Meldungen, Benachrichtigungen und E-Mails, links der deutsche
 * Ausgangstext wörtlich wie im Code, {name} steht für einen eingesetzten Wert.
 * src/lib/__tests__/i18n-address.test.ts meldet jeden Text, dem eine Fassung fehlt.
 */

/** Oberfläche mit „Sie“ */
export const KEYS_SIE: Record<string, string> = {
  ...simpleSie,
  "app.walk.otherHint": "In eigenen Worten. Ihr Helfer bekommt es mit Ihren Wünschen.",
  "app.walk.noteHint": "Zum Beispiel: Der Rosenstock bleibt stehen. Ihr Helfer sieht das, sobald Sie die Wünsche schicken.",
  "app.walk.noteAsk": "Anmerkungen: Was ist Ihnen noch wichtig?",
  "app.walk.title": "Ihre Wünsche an den Helfer",
  "app.walk.intro": "Grünabfall, Werkzeug, Zugang: Sagen Sie Ihrem Helfer, worauf es Ihnen ankommt.",
  "app.walk.sentToast": "Ihre Wünsche sind bei {name}.",
  "app.idCheck.missingTitle": "Ihr Ausweis fehlt noch",
  "app.idCheck.missingBody": "Erst nach der Prüfung können Sie Aufträge erstellen oder annehmen und Nachrichten schreiben.",
  "app.idCheck.againTitle": "Ihr Ausweis muss noch einmal geprüft werden",
  "app.idCheck.reviewTitle": "Wir prüfen Ihren Ausweis",
  "app.idCheck.reviewBody": "Sie müssen nichts weiter tun. Danach können Sie loslegen.",
  "app.idCheck.onlyThis": "Als Nächstes fehlt nur noch Ihr geprüfter Ausweis.",
  "app.emailLogin.yourCode": "Ihr Code",
  "app.emailLogin.codeText":
    "Geben Sie diesen Code dort ein, wo Sie die Anmeldung begonnen haben.",
  "app.emailLogin.codeWarning":
    "Verraten Sie den Code niemandem, auch nicht am Telefon. Hat Sie jemand danach gefragt oder haben Sie sich gar nicht angemeldet, dann schließen Sie diese Seite.",
  "app.emailLogin.expired":
    "Der Link ist abgelaufen oder wurde schon benutzt. Fordern Sie auf der Anmeldeseite einfach einen neuen an.",
  "app.emailLogin.how":
    "Sie bekommen einen Link per E-Mail und brauchen kein Passwort.",
  "app.emailLogin.linkText":
    "Sie wollten sich bei GreenMatch anmelden? Dann tippen Sie auf den Knopf. Auf einem anderen Gerät bekommen Sie hier einen Code.",
  "app.emailLogin.sent":
    "Wenn es zu dieser Adresse ein Konto gibt und die Anmeldung per E-Mail dort eingeschaltet ist, ist der Link unterwegs. Er gilt 10 Minuten. Schauen Sie auch im Spam-Ordner nach.",
  "app.secondStep.changeNote":
    "Nach jeder Anmeldung fragt der Admin-Bereich nach dem Code aus Ihrer Authenticator-App. Richten Sie ein anderes Handy ein, gelten das bisherige und der alte Notfallschlüssel nicht mehr.",
  "app.secondStep.intro":
    "Admin-Konten sind zusätzlich mit einem Code aus einer Authenticator-App geschützt, zum Beispiel Google Authenticator oder Apple Passwörter. Halten Sie Ihr Handy bereit.",
  "app.secondStep.keyText":
    "Geht das Handy verloren, tippen Sie diesen Schlüssel in die Authenticator-App auf einem neuen Handy ein. Bewahren Sie ihn im Passwortmanager oder auf Papier auf, nicht im E-Mail-Postfach. Er wird nur jetzt angezeigt.",
  "app.secondStep.lost":
    "Handy verloren? Tippen Sie Ihren Notfallschlüssel in die Authenticator-App auf einem neuen Handy ein. Ist auch der weg, lässt sich der Schritt nur in Supabase zurücksetzen.",
  "app.secondStep.oldStillValid":
    "Das neue Handy ist eingerichtet, das bisherige gilt aber noch. Bitte richten Sie es noch einmal ein.",
  "admin.attention.sub": "Das wartet auf Sie.",
  "app.bookingForm.hasYourRequestAsSoon":
    "Ihre Anfrage ist bei {helperName}. Sobald die Zusage da ist, sehen Sie es hier.",
  "app.bookingForm.onlySeesYourStreetAfter":
    "{helperName} sieht Ihre Straße erst nach der Zusage.",
  "app.bookingForm.pleaseChooseADayAnd":
    "Bitte wählen Sie einen Tag und eine Uhrzeit.",
  "app.bookingForm.youPay": ". Sie bezahlen",
  "app.bookingScheduler.stillMissingGoBackAnd":
    "Es fehlt noch: {x}. Gehen Sie zurück und ergänzen Sie die Angaben.",
  "app.bookingScheduler.thisHelperDoesntHaveA":
    "Dieser Helfer hat noch kein festes Angebot. Sie senden eine Anfrage mit Ihrem Preisvorschlag, der Helfer kann sie annehmen oder ablehnen.",
  "app.bookingScheduler.yourAppointment": "Ihr Termin",
  "app.bookingScheduler.yourSuggestedPrice": "Ihr Preisvorschlag (€)",
  "app.cancelGigSection.theJobEndsForBoth":
    "Der Auftrag wird für beide Seiten beendet. Der Helfer sieht Ihre Begründung.",
  "app.chat.contactLeft":
    "Sie haben hier schon oft Kontaktdaten geschickt. Noch {n} solche Nachrichten, dann ist dieser Chat für Sie gesperrt und auch jeder Chat mit Jugendlichen.",
  "app.chat.contactLeftOne":
    "Sie haben hier schon oft Kontaktdaten geschickt. Noch eine solche Nachricht, dann ist dieser Chat für Sie gesperrt und auch jeder Chat mit Jugendlichen.",
  "app.chat.dontSharePrivateContactDetails":
    "Tauschen Sie keine privaten Kontaktdaten aus. Bei akuter Gefahr: Notruf 112.",
  "app.chat.lockedAppeal":
    "So können Sie widersprechen",
  "app.chat.lockedChat":
    "Sie können in diesem Chat nicht mehr schreiben, weil Sie hier zu oft Kontaktdaten geschickt haben.",
  "app.chat.lockedYouth":
    "Sie können Jugendlichen derzeit nicht schreiben, weil Sie in einem anderen Chat zu oft Kontaktdaten geschickt haben.",
  "app.chat.noMessagesYetWriteThe":
    "Noch keine Nachrichten. Schreiben Sie die erste Nachricht.",
  "app.common.customersAreWaitingForYour": "Kunden warten auf Ihre Antwort",
  "app.common.howMuchWouldYouLike": "Wie viel möchten Sie bezahlen?",
  "app.common.pleaseChooseWhatNeedsTo":
    "Bitte wählen Sie aus, was gemacht werden soll.",
  "app.common.pleaseEnterAnAmountFor":
    "Bitte geben Sie einen Betrag an, zum Beispiel 30,00.",
  "app.common.pleaseFillInStreetHouse":
    "Bitte füllen Sie Straße, Hausnummer, Postleitzahl und Stadtteil aus.",
  "app.common.pleaseWriteHowMuchYoud":
    "Bitte schreiben Sie, wie viel Sie bezahlen möchten, zum Beispiel 30.",
  "app.common.thatDidntWorkPleaseTry":
    "Das hat nicht geklappt. Bitte versuchen Sie es erneut.",
  "app.common.thatDidntWorkPleaseTry2":
    "Das hat nicht geklappt. Bitte versuchen Sie es später noch einmal.",
  "app.common.theServerIsntFullySet":
    "Der Server ist noch nicht vollständig eingerichtet (Service-Schlüssel fehlt). Bitte informieren Sie den Betreiber.",
  "app.common.wouldLikeToBookYou": "{customerName} möchte Sie buchen",
  "app.common.yourParentsEmailAddress": "E-Mail-Adresse Ihrer Eltern",
  "app.common.yourParentsHaveToAgree": "Ihre Eltern müssen zustimmen",
  "app.conversationList.startAConversationFromA":
    "Starten Sie eine Konversation über ein Angebot oder einen Auftrag.",
  "app.conversationList.youPrefix": "Ich: ",
  "app.createGig.chooseACategory": "Wählen Sie eine Kategorie",
  "app.createGig.describeExactlyWhatNeedsTo":
    "Beschreiben Sie genau, was zu tun ist: Größe der Fläche, Besonderheiten, vorhandenes Werkzeug … Beispiel: Die Hecke (ca. 8 m lang, 1,2 m hoch) soll zurückgeschnitten werden. Akku-Heckenschere ist vorhanden.",
  "app.createGig.describeWhatNeedsToBe":
    "Beschreiben Sie, was gemacht werden soll. Helfer in Ihrer Nähe machen Ihnen ein Angebot.",
  "app.createGig.pleaseCheckTheHighlightedDetails":
    "Bitte prüfen Sie die markierten Angaben.",
  "app.createGig.theJobIsVisibleImmediately":
    "Der Auftrag ist sofort sichtbar. Sie können ihn jederzeit zurückziehen.",
  "app.createGig.youthNote":
    "Diese Tätigkeit ist mit ausdrücklicher Zustimmung der Eltern möglich – nur bei leichter Handarbeit (bei Heckenschnitt: niedrige Hecke ohne Leiter, ca. bis 1,5 m, Handschere oder leichte Akku-/Elektro-Heckenschere). Nennen Sie in Titel oder Beschreibung ein sehr gefährliches Gerät (z. B. Motor-/Kettensäge, Bagger) oder eine Leiter, wird der Auftrag Jugendlichen nicht angezeigt.",
  "app.customerDashboard.addedToYourFavorites":
    "Zu Ihren Favoriten hinzugefügt.",
  "app.customerDashboard.allDoneNothingIsWaiting":
    "Alles erledigt. Gerade wartet nichts auf Sie.",
  "app.customerDashboard.availabilityCouldntBeLoadedPlease":
    "Die Verfügbarkeit konnte nicht geladen werden. Bitte versuchen Sie es erneut.",
  "app.customerDashboard.describeTheWorkChooseA":
    "Beschreiben Sie die Arbeit, wählen Sie einen Stadtteil und legen Sie Ihr Budget fest – oder buchen Sie unten einen Helfer.",
  "app.customerDashboard.findHelpersIntro":
    "Suchen Sie sich selbst jemanden aus und buchen Sie direkt einen Termin. Sie möchten lieber Angebote bekommen?",
  "app.customerDashboard.helpersYouveSavedReadyTo":
    "Helfer, die Sie sich gemerkt haben – direkt buchbar.",
  "app.customerDashboard.howToGetStarted": "So starten Sie",
  "app.customerDashboard.loadingYourOverview": "Ihr Überblick wird geladen …",
  "app.customerDashboard.noAppointmentPlannedYetAs":
    "Noch kein Termin geplant. Sobald ein Helfer bestätigt, sehen Sie ihn hier.",
  "app.customerDashboard.noConversationsYetWriteTo":
    "Noch keine Unterhaltung. Schreiben Sie einem Helfer direkt aus seinem Profil – bevor Sie buchen.",
  "app.customerDashboard.noMatchingHelperFoundLoosen":
    "Kein passender Helfer gefunden. Lockern Sie die Filter – oder veröffentlichen Sie einen Auftrag, dann melden sich Helfer bei Ihnen.",
  "app.customerDashboard.oneThingIsWaitingFor": "Eine Sache wartet auf Sie.",
  "app.customerDashboard.paidAndPlannedPerMonth":
    "Bezahlt und geplant je Monat als Diagramm – und wofür Sie Helfer buchen. Standardmäßig ausgeblendet.",
  "app.customerDashboard.removedFromYourFavorites":
    "Aus Ihren Favoriten entfernt.",
  "app.customerDashboard.searchByServicePlaceAnd":
    "Suchen Sie nach Leistung, Ort und Bewertung. Ihre Filter werden gemerkt.",
  "app.customerDashboard.tapTheHeartInThe":
    "Tippen Sie in der Helfer-Suche auf das Herz, um Helfer zu merken. Hier finden Sie sie schnell wieder.",
  "app.customerDashboard.thingsAreWaitingForYou":
    "{openTasks} Dinge warten auf Sie.",
  "app.customerDashboard.threeShortStepsToYour":
    "Drei kurze Schritte zum ersten Auftrag. Verschwindet, sobald Sie einen Auftrag haben.",
  "app.customerDashboard.whatYouBookHelpersFor": "Wofür Sie Helfer buchen",
  "app.customerDashboard.youDontHaveAJob":
    "Sie haben noch keinen Auftrag. Beschreiben Sie, was gemacht werden soll – Helfer in Ihrer Nähe melden sich.",
  "app.customerDashboard.youPayTheHelperDirectly":
    "Sie bezahlen den Helfer nach der Arbeit direkt. GreenMatch nimmt kein Geld entgegen und kostet derzeit nichts.",
  "app.customerDashboard.yourJobsAsARing":
    "Ihre Aufträge als Ring und ein Mini-Kalender mit Ihren Terminen.",
  "app.customerDashboard.yourLatestConversationsUnreadOnes":
    "Ihre letzten Unterhaltungen. Ungelesene sind markiert.",
  "app.customerDashboard.yourNextConfirmedJobAt":
    "Ihr nächster bestätigter Einsatz auf einen Blick.",
  "app.customizableDashboard.allSectionsAreHiddenThats":
    "Alle Bereiche sind ausgeblendet. Das ist okay – holen Sie sich einfach zurück, was Sie brauchen.",
  "app.customizableDashboard.chooseWhatYouWantTo":
    "Wählen Sie aus, was Sie sehen möchten, und ordnen Sie es so an, wie es für Sie passt. Ihre Auswahl wird auf diesem Gerät gespeichert.",
  "app.errorPage.failedHint":
    "Die Seite konnte nicht geladen werden. Bitte versuchen Sie es noch einmal.",
  "app.feedback.commentGood": "Was gefällt Ihnen? (freiwillig)",
  "app.feedback.failed":
    "Das ließ sich gerade nicht abschicken. Versuchen Sie es bitte noch einmal.",
  "app.feedback.intro":
    "Sie haben schon ein paar Aufträge hinter sich. Wie kommen Sie mit der App zurecht?",
  "app.feedback.privacy":
    "Wir speichern Ihre Antwort ohne Ihren Namen. Schreiben Sie bitte keine Namen oder Adressen hinein.",
  "app.garden.estimateDue":
    "Nach der Jahreszeit geschätzt könnte es bald wieder dran sein. Ob es stimmt, sehen Sie am besten selbst.",
  "app.garden.hidden": "Nicht in Ihrem Garten: {names}",
  "app.garden.hint":
    "Tippen Sie an, worum es geht. Was wie hoch steht, ist nach der Jahreszeit geschätzt.",
  "app.garden.lastSelf": "Von Ihnen gemacht: {when}",
  "app.gigs.cancelBody":
    "{customerName} verlässt sich bei „{title}“ auf Sie und bekommt sofort Bescheid. Das lässt sich nicht zurücknehmen.",
  "app.growthChecklistWidget.turnOnAvailableTodayWhen":
    '"Heute verfügbar" aktivieren, wenn Sie wirklich Zeit haben',
  "app.growthChecklistWidget.writeAMeaningfulDescriptionOf":
    "Aussagekräftige Beschreibung Ihrer Leistungen schreiben",
  "app.guardianInviteStep.copyingDidntWorkSelectThe":
    "Kopieren hat nicht geklappt – markieren Sie den Link und kopieren Sie ihn von Hand.",
  "app.guardianInviteStep.forYourSafetyAParent":
    "Für Ihre Sicherheit ist ein Eltern-Konto Pflicht. Dort sehen Ihre Eltern Ihre Aufträge (Ort, Zeit, Auftraggeber, Art der Tätigkeit), geben jeden Auftrag frei und können Ihr Konto jederzeit pausieren.",
  "app.guardianInviteStep.giveThisLinkToYour":
    "Geben Sie diesen Link Ihren Eltern. Ihre Eltern legen damit ihr eigenes Eltern-Konto an, lassen ihre Identität prüfen, bestätigen die Verbindung zu Ihnen und geben die Einwilligung ab. Der bloße Link ersetzt das nicht – bis dahin ist die Elternbestätigung ausstehend und Ihr Profil für keinen Auftrag freigeschaltet.",
  "app.guardianInviteStep.invitationSentYourParentsHavent":
    "Einladung gesendet{x}. Ihre Eltern haben das Konto noch nicht angelegt.",
  "app.guardianInviteStep.linkCreatedNowPassIt":
    "Link erstellt. Geben Sie ihn jetzt an Ihre Eltern weiter.",
  "app.guardianInviteStep.parentalConfirmationPendingYouveCreated":
    "Elternbestätigung ausstehend: Sie haben einen Link erstellt, aber Ihre Eltern haben das Konto noch nicht angelegt. Erzeugen Sie bei Bedarf unten einen neuen Link.",
  "app.guardianInviteStep.theEmailCouldntBeSent":
    "Die E-Mail konnte nicht versendet werden. Geben Sie Ihren Eltern stattdessen den Link unten weiter.",
  "app.guardianInviteStep.theEmailWasOnlyJust":
    "Die E-Mail wurde gerade erst gesendet. Bitte warten Sie ein paar Minuten.",
  "app.helperDashboard.howManyOfYourRecent":
    "Wie viele Ihrer letzten Aufträge offen, laufend oder erledigt sind. Standardmäßig ausgeblendet – die Erfolgsquote oben und die Liste „Letzte Aufträge“ zeigen das Wichtigste schon.",
  "app.helperDashboard.newJobsNearYou": "Neue Aufträge in Ihrer Nähe",
  "app.helperDashboard.newRequestsFromCustomersWaiting":
    "Neue Anfragen von Kunden, die auf Ihre Antwort warten.",
  "app.helperDashboard.noRequestIsWaitingFor":
    "Gerade wartet keine Anfrage auf Sie.",
  "app.helperDashboard.oneRequestIsWaitingFor":
    "Eine Anfrage wartet auf Ihre Antwort.",
  "app.helperDashboard.requestsAreWaitingForYour":
    "{count} Anfragen warten auf Ihre Antwort.",
  "app.helperDashboard.seeWhatCustomersAreLooking":
    "Schauen Sie sich an, was Kunden gerade suchen, und machen Sie ein Angebot.",
  "app.helperDashboard.yourJobs": "Ihre Einsätze",
  "app.helperDashboard.yourLatestJobsClickOne":
    "Ihre neuesten Aufträge. Ein Klick öffnet die Details.",
  "app.helperDashboard.youreNowOffline": "Sie sind jetzt offline.",
  "app.helperDashboard.youreNowOnlineYoullBe":
    "Sie sind jetzt online. Sie werden benachrichtigt, sobald eine neue Anfrage reinkommt.",
  "app.helperPage.immediatelyIfBehavedBadlyYou":
    "an. Hat sich {name} schlecht verhalten, können Sie das melden. Nach dem Blockieren können Sie einander nicht mehr schreiben.",
  "app.helperPage.inDangerCall": "Bei Gefahr rufen Sie sofort die",
  "app.helperProfile.toProtectTeensTheChat":
    "Zum Schutz von Jugendlichen öffnet sich der Chat erst, wenn Sie beide einen gemeinsamen Auftrag haben.",
  "app.helperRequests.counterofferAcceptedPleaseConfirmThe":
    "Gegenangebot angenommen! Bitte bestätigen Sie den Auftrag unten.",
  "app.helperRequests.counterofferItsYourTurn": "Gegenangebot – Sie sind dran",
  "app.helperRequests.customerJobsYouveBidOn":
    "Aufträge von Kunden, auf die Sie geboten haben, mit dem aktuellen Stand Ihrer Anfrage.",
  "app.helperRequests.theParentalApprovalHasExpired":
    "Die Eltern-Freigabe ist abgelaufen. Sie können ein neues Gebot abgeben.",
  "app.helperRequests.thePriceIsAgreedPlease":
    "Der Preis ist vereinbart. Bitte bestätigen Sie den Auftrag weiter unten.",
  "app.helperRequests.waitingForYourParents": "Wartet auf Ihre Eltern",
  "app.helperRequests.youWithdrewTheBid": "Sie haben das Gebot zurückgezogen.",
  "app.helperRequests.yourBid": "Ihr Gebot:",
  "app.helperRequests.yourParentsDidntApproveThe":
    "Ihre Eltern haben das Gebot nicht freigegeben.",
  "app.helperRequests.yourParentsHaveToApprove":
    "Ihre Eltern müssen das Gebot im Eltern-Konto freigeben, erst dann geht es an den Kunden.",
  "app.helperWidgets.asSoonAsYouAccept":
    " Sobald Sie eine Anfrage annehmen, erscheint er hier.",
  "app.helperWidgets.forYourAnswer": " {x} auf Ihre Antwort.",
  "app.helperWidgets.theresNothingInThisPeriod":
    "In diesem Zeitraum gibt es noch nichts. Sobald ein Kunde bestätigt, dass er Sie bezahlt hat, erscheint es hier.",
  "app.faceCheck.title": "Foto von Ihrem Gesicht",
  "app.faceCheck.how": "Halten Sie den Zettel mit dem Code neben Ihr Gesicht und fotografieren Sie sich von vorn, bei gutem Licht, ohne Sonnenbrille und Mütze. Nur Sie sind auf dem Bild, der Ausweis kommt nicht mit drauf.",
  "app.faceCheck.redactKeepPortrait": "Ziehen Sie mit Finger oder Maus schwarze Felder über alles außer Name, Geburtsdatum, Gültigkeit, Lichtbild und Ihrem Prüfcode. Das passiert nur in Ihrem Browser.",
  "app.identityDocumentForm.imagesOnlyJpgPngWebp":
    "Nur Bilder (JPG, PNG, WebP), höchstens 10 MB. Nach der Auswahl können Sie alles schwärzen, was wir nicht brauchen. Das Original und Standortdaten (EXIF) verlassen Ihren Browser nicht.",
  "app.identityDocumentForm.optionalNoteForOurTeam":
    "Optional: Hinweis für unser Team (z. B. Link zu Ihrer Website)",
  "app.identityDocumentForm.photoOfYourIdRedacted":
    "Foto Ihres Ausweises (geschwärzt, nur JPG, PNG oder WebP)",
  "app.identityDocumentForm.tapThePlusToPut":
    "Tippen Sie auf das Plus, um das Foto Ihres Ausweises in den Ordner zu legen.",
  "app.identityDocumentForm.tooManyRejectedAttemptsPlease":
    "Zu viele abgelehnte Versuche. Bitte schreiben Sie uns eine E-Mail, dann prüfen wir Ihren Ausweis persönlich.",
  "app.identityDocumentForm.weAlreadyHaveYourRequest":
    "Ihre Anfrage liegt bereits bei uns.",
  "app.identityDocumentForm.yourCheckCodeHasExpired":
    "Ihr Prüfcode ist abgelaufen. Bitte machen Sie ein neues Foto mit dem neuen Code.",
  "app.identityDocumentForm.yourPhotoIsInThe":
    "Ihr Foto liegt im Ordner. Klicken Sie auf den Ordner, um es sich anzusehen.",
  "app.inbox.requestsToYouAndEverything":
    "Anfragen an Sie und alles, was sich bei Ihren Aufträgen getan hat.",
  "app.jobCards.didYouGive": "Haben Sie {helperName} {price} gegeben?",
  "app.jobCards.doYouReallyWantTo": "Möchten Sie wirklich absagen?",
  "app.jobCards.doesTheDayNoLonger":
    " Passt der Tag nicht mehr? Dann schlagen Sie einen anderen vor.",
  "app.jobCards.giveTheDirectlyForExample":
    "Geben Sie {helperName} die {price} direkt, zum Beispiel bar. Drücken Sie danach auf den Knopf.",
  "app.jobCards.hasReceivedYourAppointment":
    "Ihr Termin ist bei {helperName} angekommen.",
  "app.jobCards.hasReceivedYourPrice":
    "Ihr Preis ist bei {helperName} angekommen.",
  "app.jobCards.haveYouPaid": "Haben Sie {helperName} bezahlt?",
  "app.jobCards.noAnswerYetYouDont":
    ". Die Antwort fehlt noch. Sie müssen nichts weiter tun.",
  "app.jobCards.onlyPressYesIfThe":
    "Drücken Sie nur auf „Ja“, wenn die Arbeit fertig ist und Sie bezahlt haben. Das lässt sich nicht zurücknehmen. GreenMatch überweist kein Geld.",
  "app.jobCards.payDirectlyAfterTheWork":
    "Bezahlen Sie {helperName} nach der Arbeit direkt, zum Beispiel bar.",
  "app.jobCards.pleaseChooseAReasonFirst":
    "Bitte wählen Sie zuerst einen Grund aus.",
  "app.jobCards.pleaseWriteAnAmountIn":
    "Bitte schreiben Sie einen Betrag in Euro, zum Beispiel 30.",
  "app.jobCards.requestedAppointmentYouDontHave":
    "Gewünschter Termin: {scheduledat}. Sie müssen nichts weiter tun.",
  "app.jobCards.thankYouYourReviewHas":
    "Danke, Ihre Bewertung ist gespeichert.",
  "app.jobCards.theFreeTimesCantBe":
    "Die freien Zeiten sind gerade nicht zu sehen. {reason} Schreiben Sie {helperName} am besten eine Nachricht.",
  "app.jobCards.theWorkIsFinishedPay":
    "Die Arbeit ist fertig. Bezahlen Sie {helperName} direkt und drücken Sie danach auf den Knopf.",
  "app.jobCards.wouldYouLikeToWithdraw":
    "Möchten Sie die Anfrage zurückziehen?",
  "app.jobCards.wouldYouLikeToWrite":
    "Möchten Sie noch etwas dazu schreiben? Sie können das Feld leer lassen.",
  "app.jobCards.youSuggested": "Sie haben",
  "app.jobCards.youSuggestedTo":
    "Sie haben {helperName} {price} vorgeschlagen.",
  "app.jobCards.yourPriceInEuros": "Ihr Preis in Euro",
  "app.jobCards.yourWork": "Ihre Arbeit:",
  "app.jobCards.youveAcceptedTheOfferFrom":
    "Sie haben das Angebot von {helperName} angenommen.",
  "app.jobCards.youveAskedTheyHaventAccepted":
    "Sie haben {helperName} gefragt. Die Zusage fehlt noch.",
  "app.jobCards.youveDeclinedTheOfferFrom":
    "Sie haben das Angebot von {helperName} abgelehnt.",
  "app.jobHeadline.choose": "Wählen Sie Ihren Helfer",
  "app.jobHeadline.date": "Schlagen Sie einen Termin vor",
  "app.jobHeadline.done": "Ihr Garten ist fertig",
  "app.jobOverview.waitingMany": "{count} Aufträge warten auf Sie",
  "app.jobOverview.waitingOne": "Ein Auftrag wartet auf Sie",
  "app.jobView.chooseSentence":
    "Nehmen Sie ein Angebot an oder machen Sie ein Gegenangebot.",
  "app.jobView.readySentence":
    "Nach der Arbeit bezahlen Sie den Helfer direkt und schließen den Auftrag ab.",
  "app.jobView.yourPrice": "Ihr Preis",
  "app.listingDetail.bookedNowSuggestAnAppointment":
    "Gebucht! Schlagen Sie jetzt einen Termin vor. Der Helfer muss den Auftrag noch bestätigen.",
  "app.listingDetail.forThisEndsTheAuction":
    "„{title}“ für {buyNowPriceCents}. Die Auktion endet damit sofort. Den Termin schlagen Sie danach vor, bezahlt wird direkt beim Helfer.",
  "app.listingDetail.pleaseBidAtLeast":
    "Bitte bieten Sie mindestens {minNextBid}.",
  "app.listingDetail.pleaseEnterTheFullAddress":
    "Bitte geben Sie die vollständige Adresse in Freiburg an.",
  "app.listingDetail.priceOfferSentYoullFind":
    "Preisvorschlag gesendet! Die Antwort finden Sie unter „Angebote von Helfern“ bei „Meine Preisvorschläge“.",
  "app.listingDetail.thisIsYourOwnListing": "Das ist Ihr eigenes Angebot.",
  "app.listingDetail.toProtectTeensTheChat":
    "Zum Schutz von Jugendlichen öffnet sich der Chat erst, wenn Sie beide einen gemeinsamen Auftrag haben. Fragen Sie dafür zuerst einen Termin an.",
  "app.listingDetail.yourBid": "Ihr Gebot (€)",
  "app.listingDetail.yourBidIsBindingIf":
    "Ihr Gebot ist verbindlich. Gewinnen Sie die Auktion, entsteht daraus ein Auftrag.",
  "app.listingDetail.yourPrice": "Ihr Preis (€)",
  "app.maintenanceGate.wereWorkingOnGreenmatchRight":
    "Wir arbeiten gerade an GreenMatch. Ihre Aufträge und Nachrichten sind sicher gespeichert. Bitte schauen Sie in Kürze wieder vorbei.",
  "app.marketplace.counterofferAcceptedPleaseConfirmThe":
    "Gegenangebot angenommen! Bitte bestätigen Sie den Auftrag unter „Meine Aufträge“.",
  "app.marketplace.customersBudgetYouCanAsk":
    "Budget des Kunden: {budgetcents}. Sie können weniger verlangen.",
  "app.marketplace.findJobsNearYouAnd":
    "Finden Sie Aufträge in Ihrer Nähe und geben Sie Ihr Angebot ab.",
  "app.marketplace.introduceYourselfBrieflyDescribeYour":
    "Stellen Sie sich kurz vor, beschreiben Sie Ihre Erfahrung…",
  "app.marketplace.noJobsFoundTryDifferent":
    "Keine Aufträge gefunden. Versuchen Sie andere Filter.",
  "app.marketplace.noOpenJobsNearYou":
    "Noch keine offenen Aufträge in Ihrer Nähe.",
  "app.marketplace.waitingForAnAnswer": "Wartet auf Antwort",
  "app.marketplace.youCanSeeTheStatus":
    "Den Stand Ihrer Anfrage sehen Sie unter „Aufträge“.",
  "app.marketplace.youHaventMadeAnyOffers":
    "Sie haben noch keine Angebote abgegeben.",
  "app.marketplace.youReceive": "Sie erhalten",
  "app.marketplace.yourBidCounteroffer":
    "Ihr Gebot: {bidcents}, Gegenangebot: {counterbidcents}",
  "app.marketplace.yourOffer": "Ihr Angebot (€) *",
  "app.marketplace.yourOffer2": "Ihr Angebot",
  "app.messages.chooseAConversationFromThe":
    "Wählen Sie eine Konversation aus der Liste aus, um Nachrichten zu lesen und zu senden.",
  "app.myGigs.hereYouSeeWhatsIn":
    "Hier sehen Sie, was läuft und was als Nächstes dran ist.",
  "app.myGigs.onlyConfirmOnceIsDone":
    "Bestätigen Sie nur, wenn „{title}“ erledigt ist und Sie {x} ({formatEuros}) bezahlt haben. GreenMatch überweist kein Geld.",
  "app.myGigs.payTheHelperDirectlyThen":
    "Bezahlen Sie den Helfer direkt und schließen Sie den Auftrag dann ab. Danach können Sie sich gegenseitig bewerten. GreenMatch überweist kein Geld.",
  "app.myGigs.postYourFirstJobAnd":
    "Erstellen Sie Ihren ersten Auftrag und erhalten Sie Angebote von Helfern in Ihrer Nähe.",
  "app.myGigs.reviewTheWorkOf":
    "„{title}“ – Bewerten Sie die Arbeit von {helperName}",
  "app.myGigs.reviewTheWorkOf2": "Bewerten Sie die Arbeit von {helperName}",
  "app.myGigs.theHelperHasYourCounteroffer":
    "Ihr Gegenangebot liegt beim Helfer. Er kann es annehmen oder ein neues Gebot machen.",
  "app.myGigs.theJobIsCompletedPay":
    "Der Auftrag ist abgeschlossen. Bezahlen Sie den Helfer direkt und bestätigen Sie das hier.",
  "app.myGigs.thePriceIsAgreedNow":
    "Der Preis steht. Wählen Sie jetzt einen Termin aus, der Helfer bekommt ihn sofort angezeigt.",
  "app.myGigs.youConfirmThatYouHave":
    "Sie bestätigen, dass Sie {x} für „{title}“ ({formatEuros}) bezahlt haben. GreenMatch überweist kein Geld.",
  "app.myOffersCard.acceptedNowSuggestAnAppointment":
    "Angenommen! Schlagen Sie jetzt unter „Meine Aufträge“ einen Termin vor.",
  "app.myOffersCard.counterofferForYou": "Gegenangebot für Sie",
  "app.myOffersCard.yourOffer": "Ihr Vorschlag: {amountCents}",
  "app.openJobCard.nobodyHasRepliedYetYou":
    "Es hat sich noch niemand gemeldet. Sie müssen nichts tun.",
  "app.openJobCard.pleaseChooseADayFirst": "Bitte wählen Sie zuerst einen Tag.",
  "app.openJobCard.pleaseChooseAReasonFirst":
    "Bitte wählen Sie zuerst einen Grund.",
  "app.openJobCard.thereAreOffersYoullFind":
    "{offers} Angebote sind da. Sie finden sie oben.",
  "app.openJobCard.thereIsOneOfferYoull":
    "Ein Angebot ist da. Sie finden es oben.",
  "app.pages.hereYouWriteMessagesAnd":
    "Hier schreiben Sie Nachrichten und melden Probleme.",
  "app.pages.noHelperIsFreeAt":
    "Zurzeit ist kein Helfer frei. Sie können Ihre Arbeit ausschreiben.",
  "app.pages.nobodyYetBookSomeoneFirst":
    "Noch niemand. Buchen Sie zuerst jemanden.",
  "app.pages.offersForYou": "Angebote für Sie",
  "app.pages.thenYouChooseTheWork":
    "Danach wählen Sie Arbeit, Tag und Uhrzeit.",
  "app.pages.thisIsWaitingForYou": "Das wartet auf Sie",
  "app.pages.whatWouldYouLikeTo": "Was möchten Sie tun?",
  "app.pages.whoWouldYouLikeTo": "Wen möchten Sie buchen?",
  "app.pages.youAlreadyKnowThem": "Kennen Sie schon. ",
  "app.pages.youChooseSomeoneAndPick":
    "Sie suchen sich jemanden aus und wählen Tag und Uhrzeit.",
  "app.pages.youDontHaveAnyAppointments": "Sie haben noch keine Termine.",
  "app.pages.youSayWhatNeedsTo":
    "Sie sagen, was zu tun ist. Helfer melden sich bei Ihnen.",
  "app.pages.yourHelper": "Ihr Helfer",
  "app.pages.yourHelpers": "Ihre Helfer",
  "app.pages.yourNextAppointment": "Ihr nächster Termin",
  "app.partner.1RequestWaiting": "1 Anfrage wartet auf Sie",
  "app.partner.allCustomersYouHaveJobs":
    "Alle Auftraggeber, für die Sie Aufträge haben – mit Terminen, Zahlungen und Verlauf an einem Ort.",
  "app.partner.allHelpersWhoWorkOr":
    "Alle Helfer, die für Sie arbeiten oder gearbeitet haben – mit Terminen, Zahlungen und Verlauf an einem Ort.",
  "app.partner.asSoonAsYouveAccepted":
    "Sobald Sie einen Auftrag angenommen haben, erscheint der Auftraggeber hier.",
  "app.partner.asSoonAsYouveChosen":
    "Sobald Sie einen Helfer für einen Auftrag gewählt oder gebucht haben, erscheint er hier.",
  "app.partner.requestsWaiting": "{count} Anfragen warten auf Sie",
  "app.partnerDetail.onlyConfirmOnceIsDone":
    "Bestätigen Sie nur, wenn „{title}“ erledigt ist und Sie den Helfer ({formatEuros}) bezahlt haben. GreenMatch überweist kein Geld.",
  "app.partnerDetail.paidByYou": "Bezahlt (von Ihnen)",
  "app.partnerDetail.youConfirmThatYouHave":
    "Sie bestätigen, dass Sie den Helfer für „{title}“ bezahlt haben. GreenMatch überweist kein Geld.",
  "app.pay.soon":
    "Geplant: Bezahlung über einen zugelassenen Zahlungsdienst. Bis dahin bezahlen Sie direkt untereinander.",
  "app.postJobForm.atFirstHelpersOnlySee":
    "Helfer sehen zuerst nur den Stadtteil, Ihre Straße erst nach Ihrer Zusage.",
  "app.postJobForm.describeTheWork": "Beschreiben Sie die Arbeit",
  "app.postJobForm.pleaseConfirmBelowThatThe":
    "Bitte bestätigen Sie unten, dass die Arbeit ungefährlich ist.",
  "app.postJobForm.pleaseConfirmTheChildProtection":
    "Bitte bestätigen Sie die Kinderschutzregeln.",
  "app.postJobForm.pleaseDescribeBrieflyWhatNeeds":
    "Bitte beschreiben Sie kurz, was zu tun ist.",
  "app.postJobForm.yourWorkHasBeenPosted":
    "Ihre Arbeit ist ausgeschrieben. Sobald sich jemand meldet, sehen Sie das Angebot unter „Termine“.",
  "app.profile.addABioCustomersPrefer":
    "Fügen Sie eine Bio hinzu – Kunden buchen lieber Helfer, die sich vorstellen.",
  "app.profile.describeYourExperienceStrengthsAnd":
    "Beschreiben Sie Ihre Erfahrungen, Stärken und Verfügbarkeit…",
  "app.profile.enterYourTimetableUnderTimetable":
    "Tragen Sie Ihren Stundenplan unter „Stundenplan & Sperrzeiten“ ein – dann bucht Sie niemand, wenn Sie keine Zeit haben.",
  "app.profile.ifYouChangeYourName":
    "Ändern Sie Ihren Namen, müssen Sie Ihren Ausweis noch einmal prüfen lassen.",
  "app.profile.manageYourPersonalDetailsAnd":
    "Verwalten Sie Ihre persönlichen Daten und Einstellungen.",
  "app.profile.turnOnWorkingTodayIn":
    'Schalten Sie "Ich arbeite heute" in der Übersicht ein, um mehr Aufträge zu bekommen.',
  "app.profile.whyWouldYouLikeTo": "Warum möchten Sie Ihr Konto löschen?",
  "app.profile.youHaventSavedAnyHelpers":
    "Sie haben noch keine Helfer als Favoriten gespeichert.",
  "app.profile.youSetYourOwnPrice":
    "Sie legen Ihren Preis selbst fest und können jede Anfrage ohne Nachteile ablehnen.",
  "app.profile.yourProfileAndLoginWill":
    "Ihr Profil und der Login werden unwiderruflich gelöscht. Einen Grund müssen Sie nicht nennen.",
  "app.recurringBlocksCard.customersOnlySeeThatThese":
    "Kunden sehen nur, dass diese Zeiten nicht buchbar sind – nicht, warum. Die Bezeichnung bleibt bei Ihnen.",
  "app.recurringBlocksCard.labelOnlyVisibleToYou":
    "Bezeichnung (nur für Sie sichtbar, optional)",
  "app.recurringBlocksCard.markTheTimesWhenYou":
    "Markieren Sie die Zeiten, in denen Sie jede Woche nicht arbeiten können (zum Beispiel Schule). Klicken Sie Felder an oder ziehen Sie mit gedrückter Maus bzw. dem Finger darüber. Dann sind nur noch Ihre freien Zeiten buchbar.",
  "app.recurringBlocksCard.noBlockedTimesYetAdd":
    "Noch keine Sperrzeiten eingetragen. Tragen Sie zum Beispiel Ihren Stundenplan ein.",
  "app.recurringBlocksCard.youCanBeFreeDuring":
    "In den Ferien können Sie frei sein: Begrenzen Sie den Stundenplan mit „Gilt bis“ oder geben Sie die Zeiten für diese Zeit wieder frei.",
  "app.redactionDialog.nothingBlackedOutYetIf":
    "Noch nichts geschwärzt. Ist auf Ihrem Foto schon alles abgedeckt, können Sie es direkt übernehmen.",
  "app.redactionDialog.useYourFingerOrMouse":
    "Ziehen Sie mit Finger oder Maus schwarze Felder über alles außer Name, Geburtsdatum, Gültigkeit und Ihrem Prüfcode. Das passiert nur in Ihrem Browser.",
  "app.redactionDialog.yourIdPhoto": "Ihr Ausweisfoto",
  "app.reminders.description": "Erinnerungen und Wünsche zu Ihren nächsten Aufträgen.",
  "app.reminders.empty": "Sobald ein Auftrag bestätigt ist, steht hier, woran Sie denken sollten.",
  "app.reminders.failed": "Die Wünsche von {name} konnten nicht geladen werden. Sehen Sie im Chat nach.",
  "app.rescheduleBox.pleaseChooseADayAnd": "Bitte wählen Sie Tag und Uhrzeit.",
  "app.rescheduleBox.yourSuggestionIsWaitingFor":
    "Ihr Vorschlag {newScheduledAt} wartet auf Antwort.",
  "app.safetyAbortButton.immediatelyYouCanStopThe":
    ". Sie können den Auftrag jederzeit abbrechen – ohne negative Bewertung und ohne Begründung.",
  "app.safetyAbortButton.inAcuteDangerCallThe":
    "Bei akuter Gefahr wählen Sie sofort den",
  "app.safetyActions.blockYouThenCantWrite":
    "{userName} blockieren? Sie können einander dann keine Nachrichten mehr schreiben und keine neuen Aufträge miteinander abschließen.",
  "app.safetyActions.thankYouOurTeamWill":
    "Danke – unser Team prüft Ihre Meldung.",
  "app.safetyActions.theGreenmatchTeamReviewsEvery":
    "Das GreenMatch-Team prüft jede Meldung. Bei akuter Gefahr wählen Sie bitte den Notruf 112.",
  "app.sell.asSoonAsCustomersRespond":
    "Sobald Kunden auf Ihre verhandelbaren Angebote reagieren, sehen Sie sie hier.",
  "app.sell.createYourFirstListingAnd":
    "Erstellen Sie Ihr erstes Leistungsangebot und erreichen Sie Kunden direkt im Marktplatz.",
  "app.sell.priceOfferAcceptedPleaseConfirm":
    "Preisvorschlag angenommen. Bitte bestätigen Sie den Auftrag unter „Aufträge“, sobald ein Termin steht.",
  "app.sell.yourCounteroffer": "Ihr Gegenangebot: {counterAmountCents}",
  "app.sell.yourFixedServicesThatCustomers":
    "Ihre festen Leistungen, die Kunden direkt buchen können.",
  "app.sellCreate.describeYourServiceAndDecide":
    "Beschreiben Sie Ihre Leistung und legen Sie fest, wie Kunden sie kaufen können.",
  "app.sellRoute.onlyHelperAccountsCanHave":
    "Eigene Angebote gibt es nur im Helfer-Konto. Möchten Sie auch helfen, legen Sie dafür bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.",
  "app.serviceListingCard.nearYou": ", in Ihrer Nähe",
  "app.serviceListingForm.customersCanSuggestALower":
    "Kunden können Ihnen einen niedrigeren oder höheren Preis vorschlagen.",
  "app.serviceListingForm.pleaseDontEnterYourAddress":
    "Bitte nicht Ihre Adresse: Das sehen alle. Gearbeitet wird beim Kunden.",
  "app.serviceListingForm.whatAreYouOffering": "Was bieten Sie an?",
  "app.serviceListings.fixedServicesWithAPrice":
    "Feste Leistungen mit Preis, die Sie direkt buchen können.",
  "app.serviceListings.tryADifferentSearchOr":
    "Versuchen Sie es mit einer anderen Suche oder einem anderen Filter.",
  "app.simpleChat.pleaseWriteSomethingInThe":
    "Bitte schreiben Sie zuerst etwas in das Feld.",
  "app.simpleChat.writeSomethingTo": "Schreiben Sie {helperName} etwas",
  "app.simpleChat.you": "Ich",
  "app.simpleChat.yourMessageToHasBeen":
    "Ihre Nachricht an {helperName} ist verschickt.",
  "app.simpleParts.thatDidntWorkPleaseTry":
    "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.",
  "app.simpleView.leaveTitle": "Möchten Sie wirklich weggehen?",
  "app.simpleView.leaveText": "Was Sie eingegeben haben, ist noch nicht abgeschickt und geht dann verloren.",
  "app.simpleView.youthCheck": "{helperName} ist unter 18. Bevor Sie Jugendliche buchen können, müssen Sie sich einmal persönlich bei uns ausweisen: in einem kurzen Videogespräch oder vor Ort.",
  "app.simpleView.youthCheckContact": "Schreiben Sie uns dafür eine E-Mail:",
  "app.simpleView.youthCheckShort": "Unter 18: Vorher müssen Sie sich einmal persönlich ausweisen.",
  "app.simpleView.youthCheckPost": "Bevor Sie Jugendliche auswählen können, müssen Sie sich einmal persönlich ausweisen.",
  "app.simpleView.droppedOutLate": "Der Termin ist schon vorbei. Unter „Ausgeschrieben“ können Sie einen neuen wählen.",
  "app.simpleView.somethingMissing": "Es fehlt noch etwas. Schauen Sie bitte oben bei den roten Feldern.",
  "app.simpleView.dayOver": "Dieser Tag ist schon vorbei. Wählen Sie bitte einen neuen.",
  "app.simpleView.unansweredText": "Der gewünschte Termin {when} ist jetzt vorbei. Sie können einen anderen Tag vorschlagen oder jemand anderen suchen.",
  "app.simpleView.myDataText": "Hier ändern Sie, was wir über Sie gespeichert haben.",
  "app.simpleView.idIntro": "Vier Schritte, etwa fünf Minuten. Sie brauchen Ihren Ausweis, einen Zettel, einen Stift und etwas Papier zum Abdecken.",
  "app.simpleView.idVerified": "Ihr Ausweis ist geprüft. Sie müssen nichts weiter tun.",
  "app.simpleView.suspended": "Ihr Konto ist zurzeit gesperrt. Schreiben Sie uns bitte eine E-Mail. Die Adresse steht unter „Hilfe“.",
  "app.simpleView.idRejected": "Die Ausweisprüfung hat nicht geklappt. Bitte machen Sie ein neues Foto.",
  "app.simpleView.idAgain": "Ihr Ausweis muss noch einmal geprüft werden.",
  "app.simpleView.idStep1Text": "Schreiben Sie diesen Code groß auf einen Zettel. Er gilt {days} Tage. So sehen wir, dass das Foto wirklich von Ihnen kommt.",
  "app.simpleView.idStep2Text": "Legen Sie Ihren eigenen Ausweis mit der Vorderseite nach oben auf den Tisch und den Zettel daneben. Decken Sie dann mit Papierstreifen ab, was uns nichts angeht:",
  "app.simpleView.idStep3Text": "Fotografieren Sie Ausweis und Zettel zusammen von oben. Danach können Sie alles schwärzen, was noch zu sehen ist. Das Foto verlässt Ihr Gerät erst, wenn Sie es unten abschicken.",
  "app.simpleView.mailsOffHint": "Ohne E-Mails erfahren Sie von einer Absage erst, wenn Sie hier nachschauen.",
  "app.simpleView.deleteAddressText": "Bei der nächsten Buchung müssen Sie sie dann neu eintippen.",
  "app.simpleView.deleteText": "Ihr Profil und Ihr Zugang werden gelöscht. Offene Termine sagen wir ab. Das lässt sich nicht rückgängig machen.",
  "app.simpleView.deleteAsk": "Danach können Sie sich nicht mehr anmelden. Alle Daten in Ihrem Profil sind dann weg.",
  "app.simpleView.contactText": "Kommen Sie nicht weiter? Schreiben Sie uns eine E-Mail.",
  "app.simpleView.reportText": "Suchen Sie den Helfer in Ihrer Liste aus. Ganz unten auf seiner Seite können Sie ihn melden oder blockieren.",
  "app.simpleView.faqCancelA": "Drücken Sie oben auf „Termine“ und beim Termin auf „Absagen“. Der Helfer bekommt gleich Bescheid.",
  "app.simpleView.faqNoShowA": "Schreiben Sie ihm zuerst eine Nachricht. Kommt er nicht, sagen Sie den Termin unter „Termine“ ab und wählen Sie als Grund, dass er nicht gekommen ist. Zahlen müssen Sie dann nichts.",
  "app.simpleView.faqNoAnswerA": "Ist der gewünschte Tag vorbei, steht das unter „Termine“. Dort können Sie einen anderen Tag vorschlagen oder jemand anderen suchen.",
  "app.simpleView.filterNone": "Dafür ist gerade niemand eingetragen. Sie können die Arbeit auch ausschreiben.",
  "app.simpleView.filterAsk": "Bietet nichts Bestimmtes an. Sie können danach fragen.",
  "app.simpleView.helpersNearbyWillMakeYou":
    "Helfer aus der Nähe machen Ihnen ein Angebot. Sie entscheiden.",
  "app.simpleView.partOfThePageCouldnt":
    "Ein Teil der Seite konnte nicht geladen werden. Prüfen Sie, ob Sie Internet haben, und versuchen Sie es noch einmal.",
  "app.simpleView.thisHelperIsNoLonger":
    "Diesen Helfer gibt es hier nicht mehr. Wählen Sie bitte jemand anderen.",
  "app.simpleView.waitingForYou": "{count} warten auf Sie",
  "app.simpleView.wereCheckingYourIdRight":
    "Wir prüfen gerade Ihren Ausweis. Bis dahin klappen vielleicht noch nicht alle Knöpfe.",
  "app.simpleView.withoutTheCheckYouCant":
    "Ohne die Prüfung können Sie nicht mit allen Helfern schreiben oder Termine ausmachen.",
  "app.simpleView.yourIdIsStillMissing": "Ihr Ausweis fehlt noch.",
  "app.timePicker.unfortunatelyNothingIsFreeIn":
    "In den nächsten vier Wochen ist leider nichts frei. Schreiben Sie am besten eine Nachricht.",
  "app.tour.accountCustomer":
    "Hier finden Sie Ihr Profil und können diese Führung noch einmal starten. Mögen Sie es größer und übersichtlicher, öffnen Sie hier die einfache Ansicht.",
  "app.tour.accountHelper":
    "Hier finden Sie Ihr Profil und können diese Führung jederzeit noch einmal starten.",
  "app.tour.accountTitle": "Ihr Konto",
  "app.tour.availabilityText":
    "Zeigen Sie hier, ob Sie heute arbeiten. Für Urlaub und Zeiten, in denen Sie nie können, gibt es eigene Einstellungen.",
  "app.tour.availabilityTitle": "Wann haben Sie Zeit?",
  "app.tour.availabilityYouth":
    "Zeigen Sie hier, ob Sie heute arbeiten. Tragen Sie auch Ihren Stundenplan ein, damit Sie niemand während der Schule bucht.",
  "app.tour.bookingsText":
    "Kunden können Sie auch direkt anfragen. Hier sagen Sie zu oder ab und sehen alle Ihre Termine.",
  "app.tour.cardText":
    "Wir zeigen Ihnen Schritt für Schritt, wo Sie was finden.",
  "app.tour.findHelpersText":
    "Wählen Sie die Arbeit und Ihren Ort. Passt jemand, fragen Sie direkt einen Termin an.",
  "app.tour.findJobsText":
    "Hier suchen Sie Aufträge in Ihrer Nähe. Tippen Sie einen an, um Ihr Angebot abzugeben.",
  "app.tour.findJobsYouth":
    "Hier suchen Sie Aufträge in Ihrer Nähe. Tippen Sie einen an, um Ihr Angebot abzugeben. Ihre Eltern müssen zustimmen.",
  "app.tour.idCustomer":
    "Bevor Sie Helfer buchen oder Nachrichten schreiben können, prüfen wir, wer Sie sind. Hier starten Sie die Prüfung und sehen, wie weit sie ist.",
  "app.tour.idHelper":
    "Bevor Sie Aufträge annehmen oder Nachrichten schreiben können, prüfen wir, wer Sie sind. Hier starten Sie die Prüfung und sehen, wie weit sie ist.",
  "app.tour.idYouth":
    "Laden Sie hier Ihre Eltern ein und reichen Sie Ihre Unterlagen ein. Wenn wir alles geprüft haben, können Sie Angebote abgeben.",
  "app.tour.listingsText":
    "Bieten Sie eine Arbeit zu Ihrem Preis an, zum Beispiel Rasen mähen. Kunden können sie dann direkt buchen.",
  "app.tour.listingsYouth":
    "Bieten Sie eine Arbeit zu Ihrem Preis an, zum Beispiel Beete jäten. Sie erscheint, sobald Ihre Eltern zugestimmt haben.",
  "app.tour.messagesCustomer":
    "Hier schreiben Sie mit Ihren Helfern und klären, was noch offen ist.",
  "app.tour.messagesHelper":
    "Hier schreiben Sie mit Ihren Kunden und klären, was noch offen ist.",
  "app.tour.messagesMore":
    "Ihre Nachrichten finden Sie unter „Mehr“. Dort steht auch alles andere, was unten keinen Platz hat.",
  "app.tour.myJobsText":
    "Hier landet beides: Ihre Aufträge mit den Angeboten und Ihre gebuchten Termine.",
  "app.tour.offerText":
    "In {count} kurzen Schritten sehen Sie, wo Sie was finden. Sie können jederzeit aufhören. Später starten Sie die Führung oben rechts in Ihrem Konto.",
  "app.tour.offerTitle": "Sollen wir Ihnen alles zeigen?",
  "app.tour.offerTitleName": "Hallo {name}, sollen wir Ihnen alles zeigen?",
  "app.tour.postJobText":
    "Beschreiben Sie, was zu tun ist, und nennen Sie Ihr Budget. Helfer aus der Nähe schicken Ihnen Angebote, und Sie suchen sich eins aus.",
  "app.tour.simpleBookText":
    "Tippen Sie hier, wenn Sie einen Helfer auswählen möchten. Sie nennen einen Termin, und der Helfer sagt zu oder ab.",
  "app.tour.simpleDatesText":
    "Hier sehen Sie, wann jemand kommt. Sie können Termine auch ändern oder absagen.",
  "app.tour.simpleDatesTitle": "Ihre Termine",
  "app.tour.simpleHelpersText":
    "Hier schreiben Sie Ihren Helfern eine Nachricht.",
  "app.tour.simpleHelpersTitle": "Ihre Helfer",
  "app.tour.simplePostText":
    "Tippen Sie hier, wenn Sie nur die Arbeit beschreiben möchten. Helfer melden sich dann mit einem Preis bei Ihnen.",
  "app.tour.simpleSizeText":
    "Ist Ihnen etwas zu klein? Mit diesen drei Knöpfen stellen Sie die Schrift größer.",
  "app.tour.waysText":
    "Sie suchen sich selbst jemanden aus. Oder Sie beschreiben die Arbeit und bekommen Angebote. Nehmen Sie, was Ihnen lieber ist. Wir schauen uns beides an.",
  "app.tour.waysTitle": "Zwei Wege zu Ihrem Helfer",
  "app.trust.aboutMissing":
    "Manche Helfer haben gerade kein Schild. Schauen Sie dann ins Profil und in die Bewertungen. Ein Schild hilft beim Aussuchen, ist aber keine Garantie.",
  "app.trust.ownCalm":
    "Lassen Sie sich Zeit. Pausen ändern nichts, und ein Abbruch aus Sicherheitsgründen zählt nie gegen Sie. Auftraggeber sehen nur das Schild, nicht diese Zahlen.",
  "app.trust.ownCancelled":
    "Abgesagt oder nicht gekommen in 12 Monaten: höchstens {max} (bei Ihnen: {have})",
  "app.trust.ownCompleted": "{need} Aufträge erledigt (bei Ihnen: {have})",
  "app.trust.noShowHint":
    "Das zählt beim Vertrauens-Schild des Helfers wie eine Absage. Geben Sie es bitte nur an, wenn wirklich niemand da war.",
  "app.trust.ownNoShows":
    "Auftraggeber, die gemeldet haben, dass Sie nicht gekommen sind: {count}. Stimmt das nicht? Dann schreiben Sie uns:",
  "app.trust.ownCustomers":
    "{need} verschiedene Auftraggeber (bei Ihnen: {have})",
  "app.trust.ownNone":
    "Gerade haben Sie kein Schild. Andere sehen dann einfach nichts, auch keinen Hinweis darauf.",
  "app.trust.ownRating":
    "Mindestens {need} Sterne im Schnitt (bei Ihnen: {have})",
  "app.trust.ownTitle": "Ihr Schild",
  "app.trust.ownTop": "Das haben Sie alles geschafft:",
  "app.useReschedule.failed":
    "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.",
  "app.useReschedule.sent":
    "Ihr Vorschlag ist verschickt. Bis zur Antwort gilt der alte Termin.",
  "app.useReschedule.withdrawn": "Ihr Vorschlag ist zurückgezogen.",
  "app.verificationCard.afterASuccessfulCheckThe":
    "Nach erfolgreicher Prüfung erscheint die Kennzeichnung „Identität geprüft“ bei Angeboten und auf dem Profil. Ohne abgeschlossene Verifizierung können Sie keine Aufträge erstellen oder annehmen und keine Nachrichten senden.",
  "app.verificationCard.haveYourTradeRegistrationAnd":
    "Halten Sie Gewerbeanmeldung und USt-IdNr. bereit – wir melden uns bei Rückfragen.",
  "app.verificationCard.inviteYourParentsToThe":
    "Laden Sie Ihre Eltern zum Eltern-Konto ein und reichen Sie die Einverständniserklärung und Ihren Ausweis ein – erst nach der Prüfung können Sie bieten und Angebote einstellen.",
  "app.verificationCard.invitedYourParentsHaventSet":
    "Eingeladen – Ihre Eltern haben das Konto noch nicht angelegt.",
  "app.verificationCard.linkedPausedByYourParents":
    "Verknüpft – von Ihren Eltern pausiert.",
  "app.verificationCard.notConfirmedPleaseSubmitThe":
    "Nicht bestätigt. Bitte reichen Sie die Unterlagen erneut ein.",
  "app.verificationCard.onceOurTeamHasChecked":
    "Sobald unser Team alles geprüft hat, können Sie bieten und Angebote einstellen.",
  "app.verificationCard.parentalConfirmationPendingYourParents":
    "Elternbestätigung ausstehend: Ihre Eltern müssen ihr Konto noch verifizieren lassen und die Einwilligung abgeben.",
  "app.verificationCard.pleaseSubmitTheDocumentsAgain":
    "Bitte reichen Sie die Unterlagen erneut ein.",
  "app.verificationCard.twoSteps1AParent":
    "Zwei Schritte: (1) Ein Elternteil legt ein Eltern-Konto an und weist sich dort aus – das ist Pflicht für Ihre Sicherheit. (2) Sie reichen die unterschriebene Einverständniserklärung und Ihren eigenen Ausweis ein. Nach der Prüfung durch unser Team sind Sie verifiziert und können bieten.",
  "app.verificationCard.wereCheckingYourDocuments":
    "Wir prüfen Ihre Unterlagen",
  "app.walk.accessAsk": "Wie kommt Ihr Helfer in den Garten?",
  "app.walk.checkIntro":
    "Gehen Sie einmal durch, bevor Sie bestätigen. Was fehlt, schicken Sie Ihrem Helfer.",
  "app.walk.confirmOpen": "Bei Ihrem Rundgang ist noch offen: {points}.",
  "app.walk.local": "Bleibt auf diesem Gerät, bis Sie es schicken.",
  "app.walk.localLater":
    "Bleibt auf diesem Gerät. Schicken können Sie es, sobald Ihr Helfer feststeht.",
  "app.walk.lookHint": "Ziehen Sie am Bild, um sich umzusehen.",
  "app.walk.planAsk": "Wie wollen Sie beide anfangen?",
  "app.walk.sentOpen": "Ihre offenen Punkte sind bei {name}.",
  "app.youthDocumentsForm.aParentHasToProve":
    "Ein Elternteil muss sich im Eltern-Konto ausweisen. Danach reichen Sie hier zwei Fotos ein: die unterschriebene Einverständniserklärung und Ihren eigenen Ausweis.",
  "app.youthDocumentsForm.everyPhotoYouChooseBelow":
    "Jedes Foto, das Sie unten auswählen, landet in der Mappe. Mit dem Plus öffnen Sie die nächste fehlende Unterlage.",
  "app.youthDocumentsForm.haveYourParentsFillIn": "Lassen Sie Ihre Eltern die",
  "app.youthDocumentsForm.theVerificationFeatureIsStill":
    "Die Verifizierungsfunktion wird gerade eingerichtet. Bitte informieren Sie den Betreiber.",
  "app.youthDocumentsForm.tooManyRejectedAttemptsPlease":
    "Zu viele abgelehnte Versuche. Bitte schreiben Sie uns eine E-Mail.",
  "app.youthDocumentsForm.weAlsoNeedYourOwn":
    "ausfüllen und unterschreiben. Dazu brauchen wir Ihren eigenen Ausweis. Ihre Eltern weisen sich selbst in ihrem Eltern-Konto aus, deren Ausweis laden Sie nicht hoch.",
  "app.youthDocumentsForm.yourCheckCodeHasExpired":
    "Ihr Prüfcode ist abgelaufen. Bitte laden Sie die Seite neu und machen Sie ein neues Foto mit dem neuen Code.",
  "app.youthDocumentsForm.yourIdRedacted": "Ihr Ausweis (geschwärzt)",
  "app.youthDocumentsForm.yourOwnIdFrontSide":
    "Ihr eigener Ausweis – nur Vorderseite, mit Prüfcode daneben",
  "app.youthDocumentsForm.yourParentsGoFirst": "Zuerst sind Ihre Eltern dran:",
  "app.youthProtectionRules.andUploadTheImage": "und laden Sie das Bild hoch.",
  "app.youthProtectionRules.inTheNextStepBlack":
    "Schwärzen Sie im nächsten Schritt alles, was wir nicht brauchen. Sichtbar bleiben nur",
  "app.youthProtectionRules.itIsValidForDays":
    ". Er gilt {x} Tage. So sehen wir, dass das Foto wirklich für dieses Konto gemacht wurde. Den Ausweis einer anderen Person dürfen Sie nicht hochladen, auch nicht den Ihrer Eltern oder Kinder.",
  "app.youthProtectionRules.onlyPhotographThe": "Fotografieren Sie nur die",
  "app.youthProtectionRules.putDownYour": "Legen Sie Ihren",
  "app.youthProtectionRules.validIdAndNextTo":
    ", gültigen Ausweis hin und daneben einen Zettel mit Ihrem Prüfcode",
  "app.youthProtectionRules.youDontWantToUpload":
    "Sie möchten kein Foto hochladen? Schreiben Sie uns an",
  "auth.as.customer": "Sie registrieren sich als Auftraggeber.",
  "auth.as.helper": "Sie registrieren sich als Helfer.",
  "auth.closed":
    "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuchen Sie es später noch einmal.",
  "auth.guardianHint":
    "Sie legen ein Eltern-Konto an. Damit geben Sie Aufträge Ihres Kindes frei und sehen alle Auftragsdaten. Bitte bestätigen Sie danach Ihre E-Mail-Adresse.",
  "auth.newPassword.saved": "Ihr neues Passwort ist gespeichert.",
  "auth.newPassword.switch":
    "Sie sind gerade als {email} angemeldet. Öffnen Sie den Link nur, wenn Sie ihn selbst angefordert haben. Danach sind Sie mit dem Konto aus der E-Mail angemeldet.",
  "auth.reset.sent":
    "Wenn es zu dieser Adresse ein Konto gibt, ist der Link unterwegs. Schauen Sie auch im Spam-Ordner nach.",
  "auth.sent.signup":
    "Tippen Sie auf den Link in der E-Mail, um Ihr Konto zu bestätigen. Danach können Sie sich anmelden.",
  "auth.sent.spam":
    "Nichts angekommen? Schauen Sie auch im Spam-Ordner nach. Das kann ein paar Minuten dauern.",
  "auth.sent.title": "Schauen Sie in Ihr Postfach",
  "auth.subtitle": "Melden Sie sich an oder erstellen Sie ein Konto.",
  "auth.subtitle.reset":
    "Geben Sie Ihre E-Mail-Adresse ein. Wir schicken Ihnen einen Link für ein neues Passwort.",
  "auth.subtitle.signin": "Melden Sie sich mit Ihrem Konto an.",
  "auth.subtitle.signup":
    "Kostenlos. Danach bestätigen Sie nur noch Ihre E-Mail-Adresse.",
  "dashboard.helper.error.body":
    "Bitte laden Sie die Seite neu oder versuchen Sie es später erneut.",
  "dashboard.helper.orders.sub": "Klicken Sie auf einen Auftrag für Details.",
  "dashboard.helper.vacation.bannerBody":
    'Sie sind als "nicht verfügbar" markiert und können aktuell keine Gebote abgeben. Kunden sehen Sie nicht als buchbar.',
  "dashboard.helper.youth.banner":
    "Als Jugendliche/r gelten besondere Regeln: höchstens 2 Stunden pro Tag, nur zwischen 08:00 und 18:00 Uhr, keine schweren Maschinen. Die Zeitgrenzen prüft die Plattform automatisch, und Ihre Eltern geben jeden Auftrag einzeln frei.",
  "guest.bar.customer":
    "Namen sehen, schreiben und buchen können Sie mit Konto.",
  "guest.bar.helper":
    "Namen sehen, schreiben und Angebote abgeben können Sie mit Konto.",
  "guest.bar.title": "Sie sehen sich ohne Konto um.",
  "guest.can.availability": "Ihre freien Tage festlegen",
  "guest.can.inbox": "Benachrichtigungen zu Ihren Aufträgen bekommen",
  "guest.can.profile": "sich mit einem Profil vorstellen",
  "guest.entry.customer": "Aufträge stellen können Sie so noch nicht.",
  "guest.entry.helper": "Angebote abgeben können Sie so noch nicht.",
  "guest.gate.account": "Registrieren Sie sich jetzt, um alles zu nutzen",
  "guest.gate.also": "Außerdem können Sie dann auch",
  "guest.gate.availability":
    "Registrieren Sie sich jetzt, um Ihre freien Tage festzulegen",
  "guest.gate.customer": "Registrieren Sie sich jetzt, um Angebote abzugeben",
  "guest.gate.inbox":
    "Registrieren Sie sich jetzt, um Benachrichtigungen zu bekommen",
  "guest.gate.listing":
    "Registrieren Sie sich jetzt, um eigene Leistungen anzubieten",
  "guest.gate.message":
    "Registrieren Sie sich jetzt, um Nachrichten zu schreiben",
  "guest.gate.nearby":
    "Registrieren Sie sich jetzt, um Angebote in Ihrer Nähe zuerst zu sehen",
  "guest.gate.note.customer":
    "Das Konto ist kostenlos. Zur Sicherheit weisen sich alle aus, Sie auch.",
  "guest.gate.note.helper":
    "Das Konto ist kostenlos. Zur Sicherheit weisen sich alle aus, Sie auch. Unter 18 stimmen Ihre Eltern zu.",
  "guest.gate.offer": "Registrieren Sie sich jetzt, um Angebote zu buchen",
  "guest.gate.person": "Registrieren Sie sich jetzt, um Helfer zu buchen",
  "guest.gate.post": "Registrieren Sie sich jetzt, um Aufträge zu erstellen",
  "guest.gate.profile": "Registrieren Sie sich jetzt, um Ihr Profil zu nutzen",
  "guest.side": "Was möchten Sie sehen?",
  "lp.check.1.body":
    "Sie laden Ihren Ausweis als Foto hoch, unser Team prüft von Hand und meldet sich per E-Mail. Erst nach der Prüfung geht es mit Aufträgen, Geboten und Chat los.",
  "lp.check.2.body":
    "Wir nutzen ihn nur, um Identität und Alter zu prüfen, und löschen die Kopie danach, spätestens nach 14 Tagen. Gespeichert bleibt nur, dass Sie geprüft sind. Was wir nicht brauchen, schwärzen Sie beim Hochladen direkt im Browser.",
  "lp.check.2.title": "Was mit Ihrem Ausweis passiert",
  "lp.cta.title": "Wer harkt Ihr Laub? Fragen Sie auf dem Marktplatz.",
  "lp.end.body":
    "Anmelden kostet nichts. Sie entscheiden, wer kommt und was gemacht wird.",
  "lp.end.title": "So schön kann Ihr Garten werden.",
  "lp.faq.10.a":
    "Den Auftrag schließen Auftraggeber und Helfer direkt miteinander. Wer einen Schaden schuldhaft verursacht, haftet dafür selbst. Klären Sie beide deshalb vor dem ersten Auftrag, ob Ihre Privathaftpflicht Gartenhilfe abdeckt, und sagen Sie einander vorher, wer welches Gerät stellt. Verletzt sich jemand bei der Arbeit, ist oft die gesetzliche Unfallversicherung zuständig. GreenMatch führt die Arbeiten nicht aus und bietet keine eigene Versicherung an. Wofür wir selbst haften, steht in den Nutzungsbedingungen. Was im Schadensfall zu tun ist, steht unter „Arbeit, Versicherung, Schaden“. Bei akuter Gefahr rufen Sie 112.",
  "lp.faq.11.a":
    "Über die Melden-Funktion der Plattform. Wir prüfen Meldungen und können Nutzer sperren. Bei akuter Gefahr rufen Sie zuerst 112.",
  "lp.faq.12.a":
    "Helfer stellen ihre Leistung mit einem Preis ein. Beim Festpreis buchen Sie sofort zu diesem Preis. Bei einer Auktion legt der Helfer einen Startpreis fest, Sie bieten, und das höchste Gebot gewinnt; gibt es einen Sofortkauf-Preis, können Sie auch direkt zuschlagen. Bei „Verhandelbar“ machen Sie einen Preisvorschlag. Finden Sie nichts Passendes, schreiben Sie den Auftrag selbst aus: Helfer bieten, und Sie nehmen ein Gebot an, machen ein Gegenangebot oder lehnen ab.",
  "lp.faq.2.a":
    "Jeder weist sich per Ausweis aus, Helfer wie Auftraggeber. Im Profil starten Sie die Prüfung. Nicht benötigte Angaben schwärzen Sie direkt beim Hochladen. Jugendliche reichen zusätzlich die Einverständniserklärung ein, ihre Eltern weisen sich im Eltern-Konto aus. Unser Team prüft von Hand und meldet sich per E-Mail. Die Ausweiskopien löschen wir nach der Prüfung. Geprüfte Profile tragen ein Häkchen.",
  "lp.faq.3.a":
    "Weil Jugendliche mitarbeiten. Jeder soll wissen, mit wem er es zu tun hat, bevor der erste Chat beginnt. Das schützt Jugendliche, Eltern und auch Sie als Auftraggeber.",
  "lp.faq.4.a":
    "Wir verarbeiten ihn nur, um Identität und Alter zu prüfen, und löschen die Kopie danach. Gespeichert bleibt der Vermerk, dass Sie geprüft sind. Angaben, die wir nicht brauchen, schwärzen Sie vorher. Ihre Einwilligung können Sie für die Zukunft widerrufen. Mehr steht in der Datenschutzerklärung.",
  "lp.faq.6.a":
    "Aktuell einigen Sie sich in der App auf den Preis und regeln die Bezahlung direkt miteinander. Die abgesicherte Zahlung über Treuhand ist in Vorbereitung.",
  "lp.float.prices.body": "Bieten, chatten, sich einigen – direkt in der App.",
  "lp.free.sub":
    "Zurzeit gibt es keine Gebühren für Auftraggeber und keine Provision für Helfer. Ob Festpreis, Gebot oder Preisvorschlag: Sie vereinbaren den Preis direkt auf dem Marktplatz und regeln die Bezahlung selbst.",
  "lp.free.title":
    "Mitmachen kostet nichts. Den Preis machen Sie miteinander aus.",
  "lp.hero.sub":
    "Beete jäten, Laub harken, Rasen mähen, Hecke schneiden: Auf dem GreenMatch-Marktplatz in Freiburg schreiben Sie Aufträge aus und bekommen Gebote, oder Sie buchen fertige Angebote von Helfern aus der Nachbarschaft. Jugendliche helfen bei leichten Arbeiten und nur mit Freigabe der Eltern, Nachbarn und Profi-Gärtner übernehmen auch größere Aufgaben. Wer mitmacht, hat sich vorher per Ausweis ausgewiesen.",
  "lp.jobs.body":
    "In Freiburg finden Sie dafür Jugendliche, Nachbarn und Profi-Gärtner. Alle haben sich vorher per Ausweis ausgewiesen, und bei Jugendlichen geben die Eltern jeden Auftrag frei.",
  "lp.levels.short.title": "Wer Ihnen hilft",
  "lp.market.auction.how":
    "Sie bieten, das höchste Gebot gewinnt. Mit Startpreis, auf Wunsch mit Mindestpreis und Sofortkauf.",
  "lp.market.fixed.how": "Sie buchen sofort zum festen Preis.",
  "lp.market.more.date.body": "Beim Buchen schlagen Sie Tag und Uhrzeit vor.",
  "lp.market.more.favorites.body":
    "Der Helfer war gut? Merken Sie ihn sich und fragen Sie ihn beim nächsten Mal direkt an.",
  "lp.market.negotiable.how":
    "Sie machen einen Preisvorschlag, der Helfer antwortet.",
  "lp.market.post.body":
    "Beschreiben Sie kurz, was ansteht. Helfer in Ihrer Nähe schicken Ihnen ihre Gebote. Sie nehmen eines an, machen ein Gegenangebot oder lehnen ab.",
  "lp.market.post.title":
    "Nichts Passendes dabei? Dann schreiben Sie den Auftrag selbst aus.",
  "lp.market.sub":
    "Helfer stellen ihre Leistungen mit Preis ein. Sie schauen sich um und buchen, bieten oder machen einen Preisvorschlag, je nachdem, wie der Helfer sein Angebot eingestellt hat.",
  "lp.paths.customer.1.body":
    "Kostenlos, mit E-Mail oder Google. Danach prüfen wir Ihren Ausweis, damit alle wissen, mit wem sie es zu tun haben.",
  "lp.paths.customer.2.body":
    "Sie beschreiben den Auftrag und vergleichen die Gebote der Helfer, oder Sie buchen direkt ein fertiges Angebot.",
  "lp.paths.customer.3.body":
    "Nach getaner Arbeit bestätigen Sie den Auftrag und bewerten den Helfer.",
  "lp.paths.helper.3.body":
    "Auf Aufträge in Ihrer Nähe bieten oder eigene Leistungen einstellen: zum Festpreis, als Auktion oder verhandelbar.",
  "lp.paths.sub":
    "Auf dem GreenMatch-Marktplatz treffen Aufträge von Gartenbesitzern auf Angebote von Helfern. Suchen Sie sich Ihre Seite aus, so geht es nach der Anmeldung weiter.",
  "lp.scroll": "Scrollen Sie runter, dann geht’s los",
  "lp.steps.1.body":
    "Buchen Sie ein fertiges Angebot oder erstellen Sie einen Auftrag und lassen Sie sich Angebote schicken. Die Preise im Bild sind Beispiele.",
  "lp.steps.1.title": "Sie finden Ihren Preis",
  "lp.steps.2.title": "Ihr Helfer kommt",
  "lp.steps.3.body":
    "Laub, Rasen, Beet und Hecke: gemacht wird, was Sie miteinander ausgemacht haben.",
  "lp.steps.4.body":
    "Sie schauen sich alles an, bestätigen den Auftrag und bewerten den Helfer.",
  "lp.steps.4.title": "Ihr Garten ist fertig",
  "lp.ways.bids": "So könnten Ihre Angebote aussehen",
  "lp.ways.find.body":
    "Helfer bieten ihre Arbeit mit Preis an. Sie suchen sich etwas aus und buchen direkt.",
  "lp.ways.job.body":
    "Sie nehmen ein Angebot an, machen ein Gegenangebot oder lehnen ab.",
  "lp.ways.post.body":
    "Sie beschreiben, was zu tun ist. Helfer aus der Nähe schicken Ihnen ihre Angebote.",
  "onboarding.displayName.hint":
    "Unter diesem Namen sehen andere Sie. Er muss zu Ihrem Ausweis passen, den Nachnamen dürfen Sie abkürzen: „Mia K.“",
  "onboarding.guardianEmail.hint":
    "Freiwillig. Ihre Eltern laden Sie später im Profil ein, per E-Mail oder mit einem Link.",
  "onboarding.once":
    "Bitte wählen Sie genau: Für dieses Konto lässt sich das später nicht ändern.",
  "onboarding.role.customer.desc":
    "Sie stellen einen Auftrag ein oder buchen direkt jemanden.",
  "onboarding.role.helper_adult.desc":
    "Sie helfen ab und zu und legen Ihren Preis selbst fest.",
  "onboarding.role.helper_youth.desc":
    "Leichte Arbeiten, höchstens 2 Stunden am Tag. Ihre Eltern müssen zustimmen.",
  "onboarding.title": "Wie möchten Sie GreenMatch nutzen?",
};

/** Oberfläche mit „Du“, wo sonst gesiezt wird (Eltern) */
export const KEYS_DU: Record<string, string> = {
  ...simpleDu,
  "app.availabilityCalendar.setWhenYouCanWork":
    "Leg fest, wann du arbeiten kannst",
  "app.parents.asSoonAsHaveBeen":
    "Sobald {x} feststehen, bitten wir dich hier um deine Freigabe.",
  "app.parents.beforeYouCanGiveYour":
    "Bevor du deinem Kind zustimmen oder Aufträge freigeben kannst, müssen deine Identität und dein Alter geprüft werden.",
  "app.parents.childAccountSignedIn":
    "In diesem Browser ist gerade das Konto deines Kindes angemeldet. Bitte melde dich mit deinem Eltern-Konto an, um dein Kind und seine Anfragen zu sehen.",
  "app.parents.hereYouSeeAllJob":
    "Hier siehst du alle Auftragsdaten, gibst jeden Auftrag einzeln frei und kannst das Konto deines Kindes jederzeit pausieren.",
  "app.parents.listingsThatCreatesAndBids":
    "Angebote, die {childName} einstellt, und Gebote auf Aufträge werden erst veröffentlicht bzw. abgegeben, wenn du zustimmst.",
  "app.parents.messageFromYourChild": "Nachricht deines Kindes",
  "app.parents.newJobsArentPossibleRight":
    "Neue Aufträge sind gerade nicht möglich. Entweder hast du das Konto pausiert, oder wir haben es nach einer Sicherheitsmeldung vorsorglich getan. Dann hast du von uns eine E-Mail bekommen. Bitte sprich mit deinem Kind, bevor du es wieder aktivierst.",
  "app.parents.pauseSAccountYourChild":
    "Konto von {childName} pausieren? Dein Kind kann dann keine Gebote abgeben und keine Aufträge annehmen, bis du es wieder aktivierst.",
  "app.parents.pleaseCheckTheDetailsOnly":
    "Bitte prüfe die Angaben. Erst dein Klick auf den Button unten gilt als Entscheidung.",
  "app.parents.pleaseHaveYourParentAccount":
    "Bitte lass zuerst dein Eltern-Konto verifizieren (Ausweisprüfung).",
  "app.parents.standingApprovalRevokedYoullBe":
    "Dauerfreigabe widerrufen. Du wirst wieder wie gewohnt gefragt.",
  "app.parents.thatDidntWorkPleaseTry":
    "Das hat nicht geklappt. Bitte versuche es erneut.",
  "app.parents.theAccountIsPausedPlease":
    "Das Konto ist pausiert. Bitte aktiviere es zuerst wieder.",
  "app.parents.theJobHasChangedSince":
    "Der Auftrag wurde seit der Anfrage geändert. Dein Kind muss ihn erneut anfragen, damit du die aktuellen Angaben freigeben kannst.",
  "app.parents.theLinkHasBeenEnded":
    "Die Verknüpfung wurde beendet. Neue Aufträge sind für dein Kind gesperrt.",
  "app.parents.theListingHasChangedSince":
    "Das Angebot wurde seit der Anfrage geändert. Dein Kind muss es erneut zur Freigabe senden, damit du die aktuellen Angaben siehst.",
  "app.parents.theRequestHasExpiredYour":
    "Die Anfrage ist abgelaufen. Dein Kind kann den Auftrag in der App erneut anfragen.",
  "app.parents.thisActivityNeedsYourExplicit":
    "Diese Tätigkeit braucht deine ausdrückliche Bestätigung: Bitte klicke auf „Trotzdem erlauben“.",
  "app.parents.toLinkOneOpenYour":
    "Öffne dazu den Einladungslink deines Kindes (per E-Mail oder weitergeleitet) und melde dich an.",
  "app.parents.toReportSomethingUseReport": "Zum Melden nutze unten „Melden“.",
  "app.parents.verificationOfYourParentAccount":
    "Verifizierung deines Eltern-Kontos",
  "app.parents.waitingForYourApproval": "Wartet auf deine Freigabe",
  "app.parents.wellSendYouTheApproval":
    "Wir senden dir die Freigabe-Anfrage in Kürze zu.",
  "app.parents.wereCheckingYourIdCopy":
    "Deine Ausweiskopie wird geprüft. Wir melden uns per E-Mail.",
  "app.parents.youCanOnlyGiveConsent":
    "Die Einwilligung ist erst nach der Verifizierung deines Eltern-Kontos möglich.",
  "app.parents.youDontHavePermissionTo": "Dafür hast du keine Berechtigung.",
  "app.parents.yourAccountIsBlockedPlease":
    "Dein Konto ist gesperrt. Bitte wende dich an das GreenMatch-Team.",
  "app.parents.yourChildIsOnlyActivated":
    "Dein Kind ist erst nach der Prüfung der Unterlagen (Einverständniserklärung und Ausweis) durch unser Team freigeschaltet.",
  "app.parents.yourChildsListingsAndBids": "Angebote und Gebote deines Kindes",
  "app.parents.yourChildsSafety": "Sicherheit deines Kindes",
  "app.tour.guardianAgainText": "Hier startest du die Führung jederzeit neu.",
  "app.tour.guardianApprovalsText":
    "Ohne deine Freigabe nimmt dein Kind keinen Auftrag an. Offene Anfragen stehen hier mit allen Einzelheiten.",
  "app.tour.guardianChildText":
    "Hier siehst du, ob das Konto geprüft ist. Mit „Konto pausieren“ stoppst du neue Aufträge sofort.",
  "app.tour.guardianChildTitle": "Das Konto deines Kindes",
  "app.tour.guardianIdText":
    "Bevor du etwas freigeben kannst, prüfen wir deine Identität. Hier reichst du den Ausweis ein und siehst, wie weit die Prüfung ist.",
  "app.tour.guardianIdTitle": "Zuerst dein Ausweis",
  "app.tour.guardianLinkText":
    "Hier erscheint das Konto deines Kindes, sobald du den Einladungslink geöffnet hast.",
  "app.tour.guardianLinkTitle": "Dein Kind verbinden",
  "app.tour.guardianOffersText":
    "Auch eigene Angebote und Gebote deines Kindes gehen erst hinaus, wenn du hier zustimmst.",
  "app.tour.guardianOffersTitle": "Angebote deines Kindes",
  "app.tour.offerTextFormal":
    "In {count} kurzen Schritten siehst du, wo du was findest. Du kannst jederzeit aufhören. Später startest du die Führung oben auf dieser Seite.",
  "app.tour.offerTitleFormal": "Sollen wir dir alles zeigen?",
};

/** Meldungen und E-Mails mit „Sie“ */
export const MESSAGES_SIE: Record<string, string> = {
  "Tippe auf den Knopf, um dich anzumelden. Der Link gilt 10 Minuten und nur einmal.":
    "Tippen Sie auf den Knopf, um sich anzumelden. Der Link gilt 10 Minuten und nur einmal.",
  "Auf einem anderen Gerät zeigt die Seite einen Code. Gib ihn nur dort ein, wo du die Anmeldung selbst begonnen hast, und verrate ihn niemandem.":
    "Auf einem anderen Gerät zeigt die Seite einen Code. Geben Sie ihn nur dort ein, wo Sie die Anmeldung selbst begonnen haben, und verraten Sie ihn niemandem.",
  "Du wolltest dich nicht anmelden? Dann musst du nichts tun. Ohne diesen Link kommt niemand auf diesem Weg in dein Konto.":
    "Sie wollten sich nicht anmelden? Dann müssen Sie nichts tun. Ohne diesen Link kommt niemand auf diesem Weg in Ihr Konto.",
  // Allgemein, falls der eingesetzte Teil unten nicht einzeln vorkommt
  "{name} hat dir geschrieben{rest}.": "{name} hat Ihnen geschrieben{rest}.",
  "Dein Konto ist derzeit {state}.": "Ihr Konto ist derzeit {state}.",
  "Dein Konto ist derzeit {state}. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit {state}. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Deine Eltern haben {what} freigegeben":
    "Ihre Eltern haben {what} freigegeben",
  "Deine Eltern haben die Freigabe für {what} zurückgezogen":
    "Ihre Eltern haben die Freigabe für {what} zurückgezogen",
  "Deine Eltern haben {what} nicht freigegeben":
    "Ihre Eltern haben {what} nicht freigegeben",
  "„{title}“ wurde nicht {more}freigegeben. Sprich am besten mit deinen Eltern darüber.":
    "„{title}“ wurde nicht {more}freigegeben. Sprechen Sie am besten mit Ihren Eltern darüber.",
  ", wir schließen laufende Aufträge mit dir ab oder löschen dein Konto.":
    ", wir schließen laufende Aufträge mit Ihnen ab oder löschen Ihr Konto.",
  ". Du möchtest nicht zustimmen? Schreib an":
    ". Sie möchten nicht zustimmen? Schreiben Sie an",
  "Anfrage – wartet auf deine Zusage": "Anfrage – wartet auf Ihre Zusage",
  "Antworte zeitnah, dann geht es schneller weiter.":
    "Antworten Sie zeitnah, dann geht es schneller weiter.",
  "Auf dein eigenes Angebot kannst du nicht bieten.":
    "Auf Ihr eigenes Angebot können Sie nicht bieten.",
  "Auch dein Gesichtsbild hat gepasst und wurde gelöscht. Ein Videogespräch ist nicht mehr nötig.":
    "Auch Ihr Gesichtsbild hat gepasst und wurde gelöscht. Ein Videogespräch ist nicht mehr nötig.",
  "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Bilder erneut hoch.":
    "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN oder Unterschrift). Bitte schwärzen Sie sie dauerhaft und laden Sie die Bilder erneut hoch.",
  "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN, Lichtbild oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Kopie erneut hoch.":
    "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN, Lichtbild oder Unterschrift). Bitte schwärzen Sie sie dauerhaft und laden Sie die Kopie erneut hoch.",
  "Auf diesen Auftrag kannst du nicht bieten. Mögliche Gründe: Er ist für eine andere Altersgruppe, oder deine Verifizierung ist noch nicht abgeschlossen.":
    "Auf diesen Auftrag können Sie nicht bieten. Mögliche Gründe: Er ist für eine andere Altersgruppe, oder Ihre Verifizierung ist noch nicht abgeschlossen.",
  "Auf diesen Auftrag kannst du zurzeit nicht bieten.":
    "Auf diesen Auftrag können Sie zurzeit nicht bieten.",
  "Bei einer Auktion kannst du nur bieten oder den Sofortpreis nehmen.":
    "Bei einer Auktion können Sie nur bieten oder den Sofortpreis nehmen.",
  "Bevor du Jugendliche buchen kannst, brauchst du den persönlichen Abgleich deiner Identität (Profil → Verifizierung).":
    "Bevor Sie Jugendliche buchen können, brauchen Sie den persönlichen Abgleich Ihrer Identität (Profil → Verifizierung).",
  "Bezahle den Helfer direkt und bestätige das hier.":
    "Bezahlen Sie den Helfer direkt und bestätigen Sie das hier.",
  "Bitte akzeptiere zuerst die Kinderschutzregeln und die verbotenen Tätigkeiten (Profil → Verifizierung).":
    "Bitte akzeptieren Sie zuerst die Kinderschutzregeln und die verbotenen Tätigkeiten (Profil → Verifizierung).",
  "Bitte beschreibe den Auftrag genauer (mindestens {n} Zeichen): Was ist zu tun, wie groß ist die Fläche, welches Werkzeug ist vorhanden?":
    "Bitte beschreiben Sie den Auftrag genauer (mindestens {n} Zeichen): Was ist zu tun, wie groß ist die Fläche, welches Werkzeug ist vorhanden?",
  "Bitte beschreibe den Auftrag genauer (mindestens {n} Zeichen): Was ist zu tun, wie groß ist die Fläche, welches Werkzeug ist vorhanden? Beispiel: „{example}“.":
    "Bitte beschreiben Sie den Auftrag genauer (mindestens {n} Zeichen): Was ist zu tun, wie groß ist die Fläche, welches Werkzeug ist vorhanden? Beispiel: „{example}“.",
  "Bitte beschreibe nur kurz, was gemacht werden soll.":
    "Bitte beschreiben Sie nur kurz, was gemacht werden soll.",
  "Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in deinem Postfach, vielleicht auch im Spam-Ordner.":
    "Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse. Den Link finden Sie in Ihrem Postfach, vielleicht auch im Spam-Ordner.",
  "Bitte bestätige, dass die Tätigkeit geeignet, leicht und ungefährlich ist.":
    "Bitte bestätigen Sie, dass die Tätigkeit geeignet, leicht und ungefährlich ist.",
  "Bitte gib dein Geburtsdatum an.": "Bitte geben Sie Ihr Geburtsdatum an.",
  "Bitte gib deine Stadt an (Freiburg oder Umgebung).":
    "Bitte geben Sie Ihre Stadt an (Freiburg oder Umgebung).",
  "Bitte gib deine Stadt an (Freiburg oder Umgebung, max. 10 km).":
    "Bitte geben Sie Ihre Stadt an (Freiburg oder Umgebung, max. 10 km).",
  "Bitte gib deinen Firmennamen und deine USt-ID an.":
    "Bitte geben Sie Ihren Firmennamen und Ihre USt-ID an.",
  "Bitte gib deinen Namen an.": "Bitte geben Sie Ihren Namen an.",
  "Bitte gib die Adresse an, an der die Arbeit stattfindet (Straße und Hausnummer).":
    "Bitte geben Sie die Adresse an, an der die Arbeit stattfindet (Straße und Hausnummer).",
  "Bitte gib die Adresse an, an der die Arbeit stattfindet (Straße und Hausnummer). Beispiel: „{example}“.":
    "Bitte geben Sie die Adresse an, an der die Arbeit stattfindet (Straße und Hausnummer). Beispiel: „{example}“.",
  "Bitte gib die Adresse an, an der gearbeitet werden soll.":
    "Bitte geben Sie die Adresse an, an der gearbeitet werden soll.",
  "Bitte gib die Adresse mit Straße und Hausnummer an, zum Beispiel „Schwarzwaldstraße 12“.":
    "Bitte geben Sie die Adresse mit Straße und Hausnummer an, zum Beispiel „Schwarzwaldstraße 12“.",
  "Bitte gib ein Enddatum für die Auktion an.":
    "Bitte geben Sie ein Enddatum für die Auktion an.",
  "Bitte gib ein gültiges Geburtsdatum an.":
    "Bitte geben Sie ein gültiges Geburtsdatum an.",
  "Bitte gib eine Adresse an.": "Bitte geben Sie eine Adresse an.",
  "Bitte gib eine Freiburger Postleitzahl an, zum Beispiel 79102.":
    "Bitte geben Sie eine Freiburger Postleitzahl an, zum Beispiel 79102.",
  "Bitte gib eine Freiburger Postleitzahl an, zum Beispiel 79102. Beispiel: „{example}“.":
    "Bitte geben Sie eine Freiburger Postleitzahl an, zum Beispiel 79102. Beispiel: „{example}“.",
  "Bitte gib einen Betrag an, zum Beispiel 30,00.":
    "Bitte geben Sie einen Betrag an, zum Beispiel 30,00.",
  "Bitte gib einen Betrag an.": "Bitte geben Sie einen Betrag an.",
  "Bitte gib einen Grund für die Stornierung an.":
    "Bitte geben Sie einen Grund für die Stornierung an.",
  "Bitte gib einen Preis größer als 0€ an.":
    "Bitte geben Sie einen Preis größer als 0€ an.",
  "Bitte gib einen Startpreis größer als 0€ an.":
    "Bitte geben Sie einen Startpreis größer als 0€ an.",
  "Bitte gib einen Titel an.": "Bitte geben Sie einen Titel an.",
  "Bitte gib keine privaten Kontaktdaten weiter (Telefonnummer, E-Mail, Messenger, Links). In Chats mit Jugendlichen werden solche Nachrichten nicht zugestellt, wiederholte Versuche führen zur Sperre der Kommunikation.":
    "Bitte geben Sie keine privaten Kontaktdaten weiter (Telefonnummer, E-Mail, Messenger, Links). In Chats mit Jugendlichen werden solche Nachrichten nicht zugestellt, wiederholte Versuche führen zur Sperre der Kommunikation.",
  "Bitte lade Fotos direkt bei GreenMatch hoch. Bilder von anderen Seiten sind nicht möglich.":
    "Bitte laden Sie Fotos direkt bei GreenMatch hoch. Bilder von anderen Seiten sind nicht möglich.",
  "Bitte melde dich an.": "Bitte melden Sie sich an.",
  "Bitte melde dich erneut an.": "Bitte melden Sie sich erneut an.",
  "Bitte nenne hier noch keine genaue Adresse (Straße mit Hausnummer oder Postleitzahl). Sie wird nach der Annahme des Auftrags automatisch freigegeben – den Stadtteil darfst du nennen.":
    "Bitte nennen Sie hier noch keine genaue Adresse (Straße mit Hausnummer oder Postleitzahl). Sie wird nach der Annahme des Auftrags automatisch freigegeben – den Stadtteil dürfen Sie nennen.",
  "Bitte nenne hier noch keine genaue Adresse. Sie wird nach der Annahme des Auftrags automatisch angezeigt.":
    "Bitte nennen Sie hier noch keine genaue Adresse. Sie wird nach der Annahme des Auftrags automatisch angezeigt.",
  "Bitte prüfe deine E-Mail-Adresse.": "Bitte prüfen Sie Ihre E-Mail-Adresse.",
  "Bitte prüfe die Schreibweise der Straße – sie wurde nicht als übliche Freiburger Straße erkannt.":
    "Bitte prüfen Sie die Schreibweise der Straße – sie wurde nicht als übliche Freiburger Straße erkannt.",
  "Bitte reiche die Unterlagen erneut ein":
    "Bitte reichen Sie die Unterlagen erneut ein",
  "Bitte reiche sie noch einmal ein. Entschuldige den doppelten Aufwand.":
    "Bitte reichen Sie sie noch einmal ein. Entschuldigen Sie den doppelten Aufwand.",
  "Bitte schließe zuerst deine Verifizierung ab (Profil → Verifizierung). Danach kannst du buchen.":
    "Bitte schließen Sie zuerst Ihre Verifizierung ab (Profil → Verifizierung). Danach können Sie buchen.",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Angebote veröffentlichst (Profil → Verifizierung).":
    "Bitte schließen Sie zuerst Ihre Verifizierung ab, bevor Sie Angebote veröffentlichen (Profil → Verifizierung).",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Aufträge erstellst oder veröffentlichst.":
    "Bitte schließen Sie zuerst Ihre Verifizierung ab, bevor Sie Aufträge erstellen oder veröffentlichen.",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Nachrichten sendest.":
    "Bitte schließen Sie zuerst Ihre Verifizierung ab, bevor Sie Nachrichten senden.",
  "Bitte wähle den Stadtteil aus der Liste.":
    "Bitte wählen Sie den Stadtteil aus der Liste.",
  "Bitte wähle ein anderes Bild ({label}). Das Bild ist zu klein. Bitte lade ein größeres, gut lesbares Foto hoch.":
    "Bitte wählen Sie ein anderes Bild ({label}). Das Bild ist zu klein. Bitte laden Sie ein größeres, gut lesbares Foto hoch.",
  "Bitte wähle ein anderes Bild ({label}). Das Bild konnte nicht gelesen werden. Bitte wähle eine andere Datei.":
    "Bitte wählen Sie ein anderes Bild ({label}). Das Bild konnte nicht gelesen werden. Bitte wählen Sie eine andere Datei.",
  "Bitte wähle ein anderes Bild ({label}). {message}":
    "Bitte wählen Sie ein anderes Bild ({label}). {message}",
  "Bitte wähle ein anderes Passwort als bisher.":
    "Bitte wählen Sie ein anderes Passwort als bisher.",
  "Bitte wähle eine Leistungsart aus.":
    "Bitte wählen Sie eine Leistungsart aus.",
  "Bitte wähle, ob du helfen oder Hilfe finden möchtest.":
    "Bitte wählen Sie, ob Sie helfen oder Hilfe finden möchten.",
  "Budget und Dauer passen nicht zusammen (mehr als {n} € pro Stunde). Bitte prüfe beides.":
    "Budget und Dauer passen nicht zusammen (mehr als {n} € pro Stunde). Bitte prüfen Sie beides.",
  "Dafür fehlt dir die Berechtigung.": "Dafür fehlt Ihnen die Berechtigung.",
  "Das Bild ist zu klein. Bitte lade ein größeres, gut lesbares Foto hoch.":
    "Das Bild ist zu klein. Bitte laden Sie ein größeres, gut lesbares Foto hoch.",
  "Das Bild konnte nicht gelesen werden. Bitte wähle eine andere Datei.":
    "Das Bild konnte nicht gelesen werden. Bitte wählen Sie eine andere Datei.",
  "Das Gebot wurde inzwischen geändert. Bitte lade die Seite neu.":
    "Das Gebot wurde inzwischen geändert. Bitte laden Sie die Seite neu.",
  "Das Gegenangebot entspricht dem Gebot. Nimm das Gebot einfach an.":
    "Das Gegenangebot entspricht dem Gebot. Nehmen Sie das Gebot einfach an.",
  "Das hat leider nicht geklappt. Bitte versuche es erneut.":
    "Das hat leider nicht geklappt. Bitte versuchen Sie es erneut.",
  "Das hat leider nicht geklappt. Bitte versuche es noch einmal.":
    "Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal.",
  "Das hat nicht geklappt. Bitte versuche es noch einmal.":
    "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.",
  "Das ist ein Platzhalter und keine echte Adresse. Bitte gib die Straße an, an der gearbeitet wird.":
    "Das ist ein Platzhalter und keine echte Adresse. Bitte geben Sie die Straße an, an der gearbeitet wird.",
  "Das ist ein Platzhalter und keine echte Adresse. Bitte gib die Straße an, an der gearbeitet wird. Beispiel: „{example}“.":
    "Das ist ein Platzhalter und keine echte Adresse. Bitte geben Sie die Straße an, an der gearbeitet wird. Beispiel: „{example}“.",
  "Das ist schon der jetzige Termin. Bitte wähle einen anderen.":
    "Das ist schon der jetzige Termin. Bitte wählen Sie einen anderen.",
  "Das waren sehr viele Anfragen in kurzer Zeit. Bitte warte eine Stunde und versuche es dann noch einmal.":
    "Das waren sehr viele Anfragen in kurzer Zeit. Bitte warten Sie eine Stunde und versuchen Sie es dann noch einmal.",
  "Gerade gehen keine weiteren E-Mails raus. Nimm den Link aus der neuesten E-Mail, ältere Links gelten nicht mehr. Ist keine da, versuche es in einer Stunde noch einmal.":
    "Gerade gehen keine weiteren E-Mails raus. Nehmen Sie den Link aus der neuesten E-Mail, ältere Links gelten nicht mehr. Ist keine da, versuchen Sie es in einer Stunde noch einmal.",
  "Das waren sehr viele Versuche. Bitte warte ein paar Minuten.":
    "Das waren sehr viele Versuche. Bitte warten Sie ein paar Minuten.",
  "Dein Angebot wurde gebucht": "Ihr Angebot wurde gebucht",
  "Dein Auftrag ist wieder offen, andere Helfer können dir ein Gebot machen.":
    "Ihr Auftrag ist wieder offen, andere Helfer können Ihnen ein Gebot machen.",
  "Dein Eltern-Konto ist nicht aktiv (nicht verknüpft oder pausiert) oder dein Konto ist gesperrt. Bitte prüfe Profil → Verifizierung.":
    "Ihr Eltern-Konto ist nicht aktiv (nicht verknüpft oder pausiert) oder Ihr Konto ist gesperrt. Bitte prüfen Sie Profil → Verifizierung.",
  "Dein Eltern-Konto ist verknüpft": "Ihr Eltern-Konto ist verknüpft",
  "Dein Gebot ({bid}) für „{title}“ wurde angenommen. Bitte bestätige den Auftrag unter „Meine Aufträge“.":
    "Ihr Gebot ({bid}) für „{title}“ wurde angenommen. Bitte bestätigen Sie den Auftrag unter „Meine Aufträge“.",
  "Dein Gebot für „{title}“ wurde abgelehnt.":
    "Ihr Gebot für „{title}“ wurde abgelehnt.",
  "Dein Gebot ist noch nicht abgegeben: Wir haben deine Eltern per E-Mail um Freigabe gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.":
    "Ihr Gebot ist noch nicht abgegeben: Wir haben Ihre Eltern per E-Mail um Freigabe gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.",
  "Dein Gebot ist zu niedrig. Biete mindestens {amount}.":
    "Ihr Gebot ist zu niedrig. Bieten Sie mindestens {amount}.",
  "Dein Gebot von {amount} für „{title}“ war das höchste. Schlage jetzt einen Termin vor.":
    "Ihr Gebot von {amount} für „{title}“ war das höchste. Schlagen Sie jetzt einen Termin vor.",
  "Dein Gebot wurde abgegeben. Deine Eltern sind schon einverstanden und wurden nur informiert.":
    "Ihr Gebot wurde abgegeben. Ihre Eltern sind schon einverstanden und wurden nur informiert.",
  "Dein Gebot wurde abgelehnt": "Ihr Gebot wurde abgelehnt",
  "Dein Gebot wurde angenommen": "Ihr Gebot wurde angenommen",
  "Dein Geburtsdatum wurde schon geprüft oder wird gerade geprüft. Eine Änderung ist nur über das GreenMatch-Team möglich.":
    "Ihr Geburtsdatum wurde schon geprüft oder wird gerade geprüft. Eine Änderung ist nur über das GreenMatch-Team möglich.",
  "Dein Gegenangebot für „{title}“ wurde angenommen. Bitte bestätige den Auftrag.":
    "Ihr Gegenangebot für „{title}“ wurde angenommen. Bitte bestätigen Sie den Auftrag.",
  "Dein GreenMatch-Konto wurde eingeschränkt":
    "Ihr GreenMatch-Konto wurde eingeschränkt",
  "Dein Helfer": "Ihr Helfer",
  "Dein Helfer hat nicht zugesagt": "Ihr Helfer hat nicht zugesagt",
  "Dein Helfer schlägt einen neuen Termin vor":
    "Ihr Helfer schlägt einen neuen Termin vor",
  "Dein Konto ist derzeit als Minderjährigenprofil gesperrt.":
    "Ihr Konto ist derzeit als Minderjährigenprofil gesperrt.",
  "Dein Konto ist derzeit als Minderjährigenprofil gesperrt. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit als Minderjährigenprofil gesperrt. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit dauerhaft gesperrt.":
    "Ihr Konto ist derzeit dauerhaft gesperrt.",
  "Dein Konto ist derzeit dauerhaft gesperrt. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit dauerhaft gesperrt. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit eingeschränkt.":
    "Ihr Konto ist derzeit eingeschränkt.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Angebote veröffentlichen.":
    "Ihr Konto ist derzeit eingeschränkt. Sie können keine Angebote veröffentlichen.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Aufträge veröffentlichen.":
    "Ihr Konto ist derzeit eingeschränkt. Sie können keine Aufträge veröffentlichen.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Bewertungen schreiben oder ändern.":
    "Ihr Konto ist derzeit eingeschränkt. Sie können keine Bewertungen schreiben oder ändern.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Nachrichten senden.":
    "Ihr Konto ist derzeit eingeschränkt. Sie können keine Nachrichten senden.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine neuen Kontakte aufnehmen.":
    "Ihr Konto ist derzeit eingeschränkt. Sie können keine neuen Kontakte aufnehmen.",
  "Dein Konto ist derzeit eingeschränkt. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit eingeschränkt. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit für Aufträge gesperrt (erstellen, veröffentlichen, annehmen, bieten).":
    "Ihr Konto ist derzeit für Aufträge gesperrt (erstellen, veröffentlichen, annehmen, bieten).",
  "Dein Konto ist derzeit für Aufträge gesperrt (erstellen, veröffentlichen, annehmen, bieten). Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit für Aufträge gesperrt (erstellen, veröffentlichen, annehmen, bieten). Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit für Nachrichten und neue Kontakte gesperrt.":
    "Ihr Konto ist derzeit für Nachrichten und neue Kontakte gesperrt.",
  "Dein Konto ist derzeit für Nachrichten und neue Kontakte gesperrt. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit für Nachrichten und neue Kontakte gesperrt. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit gesperrt.": "Ihr Konto ist derzeit gesperrt.",
  "Dein Konto ist derzeit gesperrt. Bitte wende dich an das GreenMatch-Team.":
    "Ihr Konto ist derzeit gesperrt. Bitte wenden Sie sich an das GreenMatch-Team.",
  "Dein Konto ist derzeit vollständig gesperrt.":
    "Ihr Konto ist derzeit vollständig gesperrt.",
  "Dein Konto ist derzeit vollständig gesperrt. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit vollständig gesperrt. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist derzeit vorübergehend gesperrt, solange eine Prüfung läuft.":
    "Ihr Konto ist derzeit vorübergehend gesperrt, solange eine Prüfung läuft.",
  "Dein Konto ist derzeit vorübergehend gesperrt, solange eine Prüfung läuft. Grund: {reason} Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Ihr Konto ist derzeit vorübergehend gesperrt, solange eine Prüfung läuft. Grund: {reason} Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Dein Konto ist schon eingerichtet. Wenn du auf der anderen Seite mitmachen möchtest, lege bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.":
    "Ihr Konto ist schon eingerichtet. Wenn Sie auf der anderen Seite mitmachen möchten, legen Sie bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.",
  "Dein Konto ist wieder aktiv": "Ihr Konto ist wieder aktiv",
  "Dein Konto kann gerade nicht automatisch gelöscht werden. Bitte schreib dem GreenMatch-Team (Kontakt im Impressum), wir kümmern uns darum.":
    "Ihr Konto kann gerade nicht automatisch gelöscht werden. Bitte schreiben Sie dem GreenMatch-Team (Kontakt im Impressum), wir kümmern uns darum.",
  "Dein Konto wurde auf „Erwachsener Helfer“ umgestellt. Bitte verifiziere dich einmal neu mit deinem Ausweis, damit du weiter Aufträge annehmen kannst.":
    "Ihr Konto wurde auf „Erwachsener Helfer“ umgestellt. Bitte verifizieren Sie sich einmal neu mit Ihrem Ausweis, damit Sie weiter Aufträge annehmen können.",
  "Dein Konto wurde eingeschränkt": "Ihr Konto wurde eingeschränkt",
  "Dein Preisvorschlag für „{title}“ wurde angenommen. Schlage jetzt einen Termin vor.":
    "Ihr Preisvorschlag für „{title}“ wurde angenommen. Schlagen Sie jetzt einen Termin vor.",
  "Dein Preisvorschlag für „{title}“ wurde leider abgelehnt.":
    "Ihr Preisvorschlag für „{title}“ wurde leider abgelehnt.",
  "Dein Profil ist noch nicht freigeschaltet. Es fehlen Eltern-Konto oder Einwilligung.":
    "Ihr Profil ist noch nicht freigeschaltet. Es fehlen Eltern-Konto oder Einwilligung.",
  "Dein Vertragspartner ist": "Ihr Vertragspartner ist",
  "Dein Vertragspartner ist der Auftraggeber, nicht GreenMatch.":
    "Ihr Vertragspartner ist der Auftraggeber, nicht GreenMatch.",
  "Dein Vertragspartner ist der Helfer, nicht GreenMatch.":
    "Ihr Vertragspartner ist der Helfer, nicht GreenMatch.",
  "Dein Vorschlag für „{title}“ wurde abgelehnt. Es bleibt beim bisherigen Termin.":
    "Ihr Vorschlag für „{title}“ wurde abgelehnt. Es bleibt beim bisherigen Termin.",
  "Dein Vorschlag ist verschickt. Bis zur Antwort gilt der alte Termin.":
    "Ihr Vorschlag ist verschickt. Bis zur Antwort gilt der alte Termin.",
  "Dein Vorschlag ist zurückgezogen.": "Ihr Vorschlag ist zurückgezogen.",
  "Dein neues Gebot wurde abgegeben. Deine Eltern sind schon einverstanden und wurden nur informiert.":
    "Ihr neues Gebot wurde abgegeben. Ihre Eltern sind schon einverstanden und wurden nur informiert.",
  "Deine Auktion ist beendet": "Ihre Auktion ist beendet",
  "Deine Ausweisprüfung ist abgeschlossen":
    "Ihre Ausweisprüfung ist abgeschlossen",
  "Deine Buchungsanfrage für „{title}“ wurde bestätigt.":
    "Ihre Buchungsanfrage für „{title}“ wurde bestätigt.",
  "Deine Buchungsanfrage für „{title}“ wurde leider abgelehnt.":
    "Ihre Buchungsanfrage für „{title}“ wurde leider abgelehnt.",
  "Deine Eltern haben dein Angebot freigegeben":
    "Ihre Eltern haben Ihr Angebot freigegeben",
  "Deine Eltern haben dein Angebot nicht freigegeben":
    "Ihre Eltern haben Ihr Angebot nicht freigegeben",
  "Deine Eltern haben dein Gebot freigegeben":
    "Ihre Eltern haben Ihr Gebot freigegeben",
  "Deine Eltern haben dein Gebot nicht freigegeben":
    "Ihre Eltern haben Ihr Gebot nicht freigegeben",
  "Deine Eltern haben dein Konto pausiert":
    "Ihre Eltern haben Ihr Konto pausiert",
  "Deine Eltern haben dein Konto pausiert.":
    "Ihre Eltern haben Ihr Konto pausiert.",
  "Deine Eltern haben dein Konto pausiert. Bitte sprich mit ihnen.":
    "Ihre Eltern haben Ihr Konto pausiert. Bitte sprechen Sie mit ihnen.",
  "Deine Eltern haben dein Konto pausiert. Du kannst vorerst keine Gebote abgeben und keine Aufträge annehmen. Sprich am besten kurz mit ihnen.":
    "Ihre Eltern haben Ihr Konto pausiert. Sie können vorerst keine Gebote abgeben und keine Aufträge annehmen. Sprechen Sie am besten kurz mit ihnen.",
  "Deine Eltern haben dein Konto wieder freigeschaltet. Für jeden Auftrag fragen wir sie weiterhin einzeln.":
    "Ihre Eltern haben Ihr Konto wieder freigeschaltet. Für jeden Auftrag fragen wir Ihre Eltern weiterhin einzeln.",
  "Deine Eltern haben den Auftrag freigegeben":
    "Ihre Eltern haben den Auftrag freigegeben",
  "Deine Eltern haben der Nutzung von GreenMatch zugestimmt. Für jeden einzelnen Auftrag fragen wir sie weiterhin gesondert.":
    "Ihre Eltern haben der Nutzung von GreenMatch zugestimmt. Für jeden einzelnen Auftrag fragen wir Ihre Eltern weiterhin gesondert.",
  "Deine Eltern haben die Freigabe für dein Angebot zurückgezogen":
    "Ihre Eltern haben die Freigabe für Ihr Angebot zurückgezogen",
  "Deine Eltern haben die Freigabe für dein Gebot zurückgezogen":
    "Ihre Eltern haben die Freigabe für Ihr Gebot zurückgezogen",
  "Deine Eltern haben die Verknüpfung beendet. Du kannst keine neuen Aufträge annehmen, bis ein Eltern-Konto wieder verknüpft ist, das GreenMatch-Team es geprüft hat und deine Eltern zugestimmt haben. Offene Freigaben sind erloschen.":
    "Ihre Eltern haben die Verknüpfung beendet. Sie können keine neuen Aufträge annehmen, bis ein Eltern-Konto wieder verknüpft ist, das GreenMatch-Team es geprüft hat und Ihre Eltern zugestimmt haben. Offene Freigaben sind erloschen.",
  "Deine Eltern haben die Zustimmung nicht erteilt oder widerrufen. Bis dahin kannst du keine Gebote abgeben. Sprich am besten kurz mit ihnen und fordere die Zustimmung dann erneut an.":
    "Ihre Eltern haben die Zustimmung nicht erteilt oder widerrufen. Bis dahin können Sie keine Gebote abgeben. Sprechen Sie am besten kurz mit ihnen und fordern Sie die Zustimmung dann erneut an.",
  "Deine Eltern haben ihr Eltern-Konto mit deinem Konto verknüpft. Fehlen nur noch die Unterlagen (Einverständniserklärung und dein Ausweis), falls du sie noch nicht eingereicht hast.":
    "Ihre Eltern haben ihr Eltern-Konto mit Ihrem Konto verknüpft. Es fehlen nur noch die Unterlagen (Einverständniserklärung und Ihr Ausweis), falls Sie sie noch nicht eingereicht haben.",
  "Deine Eltern haben zugestimmt": "Ihre Eltern haben zugestimmt",
  "Deine Eltern haben zugestimmt. Du kannst jetzt auf Aufträge bieten und Angebote einstellen.":
    "Ihre Eltern haben zugestimmt. Sie können jetzt auf Aufträge bieten und Angebote einstellen.",
  "Deine Eltern haben „{title}“ nicht freigegeben oder die Freigabe zurückgezogen. Du kannst den Auftrag deshalb nicht annehmen.":
    "Ihre Eltern haben „{title}“ nicht freigegeben oder die Freigabe zurückgezogen. Sie können den Auftrag deshalb nicht annehmen.",
  "Deine Eltern wurden für dieses Gebot schon gefragt. Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.":
    "Ihre Eltern wurden für dieses Gebot schon gefragt. Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.",
  "Deine Eltern wurden schon gefragt. Sobald sie dein Angebot in ihrem Eltern-Konto freigeben, wird es veröffentlicht.":
    "Ihre Eltern wurden schon gefragt. Sobald sie Ihr Angebot in ihrem Eltern-Konto freigeben, wird es veröffentlicht.",
  "Deine Eltern wurden schon gefragt. Sobald sie diesen Auftrag in ihrem Eltern-Konto freigeben, kannst du ihn annehmen.":
    "Ihre Eltern wurden schon gefragt. Sobald sie diesen Auftrag in ihrem Eltern-Konto freigeben, können Sie ihn annehmen.",
  "Deine Unterlagen müssen noch ergänzt werden":
    "Ihre Unterlagen müssen noch ergänzt werden",
  "Den Auftrag schließt ihr direkt miteinander. GreenMatch ist nicht Arbeitgeber und nicht Vertragspartner.":
    "Den Auftrag schließen Sie direkt miteinander. GreenMatch ist nicht Arbeitgeber und nicht Vertragspartner.",
  "Der Auftrag ist schon zugesagt. Bitte schlage einen neuen Termin vor, die andere Seite muss zustimmen.":
    "Der Auftrag ist schon zugesagt. Bitte schlagen Sie einen neuen Termin vor, die andere Seite muss zustimmen.",
  "Der Auftrag „{title}“ wurde als abgeschlossen markiert. Der Auftraggeber hat bestätigt, dass er dich bezahlt hat. Stimmt das nicht, melde dich bitte bei uns.":
    "Der Auftrag „{title}“ wurde als abgeschlossen markiert. Der Auftraggeber hat bestätigt, dass er Sie bezahlt hat. Stimmt das nicht, melden Sie sich bitte bei uns.",
  "Der Auftraggeber hat bestätigt, dass er dich bezahlt hat. Stimmt das nicht, melde dich bitte bei uns.":
    "Der Auftraggeber hat bestätigt, dass er Sie bezahlt hat. Stimmt das nicht, melden Sie sich bitte bei uns.",
  "Der Auftraggeber hat „{title}“ zurückgezogen. Dein Gebot ist damit erledigt.":
    "Der Auftraggeber hat „{title}“ zurückgezogen. Ihr Gebot ist damit erledigt.",
  "Der Helfer hat dein Gegenangebot angenommen":
    "Der Helfer hat Ihr Gegenangebot angenommen",
  "Der Helfer hat dein Gegenangebot von {amount} für „{title}“ angenommen. Bitte lege den Termin fest.":
    "Der Helfer hat Ihr Gegenangebot von {amount} für „{title}“ angenommen. Bitte legen Sie den Termin fest.",
  "Der Helfer hat dir für „{title}“ ein neues Gebot von {amount} gemacht.":
    "Der Helfer hat Ihnen für „{title}“ ein neues Gebot von {amount} gemacht.",
  "Der Helfer muss noch zusagen. Du wirst benachrichtigt.":
    "Der Helfer muss noch zusagen. Sie werden benachrichtigt.",
  "Der Helfer muss noch zusagen. Schlage einen Termin vor, falls noch keiner feststeht.":
    "Der Helfer muss noch zusagen. Schlagen Sie einen Termin vor, falls noch keiner feststeht.",
  "Der Kunde hat dir für „{title}“ ein Gegenangebot von {amount} gemacht (dein Gebot: {bid}). Du kannst es annehmen, ein neues Gebot abgeben oder ablehnen.":
    "Der Kunde hat Ihnen für „{title}“ ein Gegenangebot von {amount} gemacht (Ihr Gebot: {bid}). Sie können es annehmen, ein neues Gebot abgeben oder ablehnen.",
  "Der Kunde hat dir schon ein Gegenangebot gemacht. Öffne „Meine Gebote“, um es anzunehmen oder ein neues Gebot abzugeben.":
    "Der Kunde hat Ihnen schon ein Gegenangebot gemacht. Öffnen Sie „Meine Gebote“, um es anzunehmen oder ein neues Gebot abzugeben.",
  "Der Link ist abgelaufen. Bitte fordere einen neuen an.":
    "Der Link ist abgelaufen. Bitte fordern Sie einen neuen an.",
  "Der Preis wurde gerade geändert. Bitte lade die Seite neu und prüfe das Angebot noch einmal.":
    "Der Preis wurde gerade geändert. Bitte laden Sie die Seite neu und prüfen Sie das Angebot noch einmal.",
  "Bitte trage zuerst einen Termin ein. Sobald er begonnen hat, kannst du den Auftrag abschließen.":
    "Bitte tragen Sie zuerst einen Termin ein. Sobald er begonnen hat, können Sie den Auftrag abschließen.",
  "Du hast dein Gebot in dieser Auktion zurückgezogen und kannst hier nicht mehr bieten.":
    "Sie haben Ihr Gebot in dieser Auktion zurückgezogen und können hier nicht mehr bieten.",
  "Der Preis deiner Auktion wurde angepasst. Sie läuft noch mindestens 24 Stunden, damit andere bieten können.":
    "Der Preis Ihrer Auktion wurde angepasst. Sie läuft noch mindestens 24 Stunden, damit andere bieten können.",
  "Der Termin hat noch nicht begonnen. Du kannst den Auftrag danach abschließen.":
    "Der Termin hat noch nicht begonnen. Sie können den Auftrag danach abschließen.",
  "Der Termin hat schon begonnen und kann nicht mehr einfach abgesagt werden. Bitte klärt es im Chat.":
    "Der Termin hat schon begonnen und kann nicht mehr einfach abgesagt werden. Bitte klären Sie es miteinander im Chat.",
  "Der Termin steht. Nach der Arbeit bezahlst du den Helfer direkt und schließt den Auftrag ab.":
    "Der Termin steht. Nach der Arbeit bezahlen Sie den Helfer direkt und schließen den Auftrag ab.",
  "Der Termin wurde inzwischen geändert. Bitte lade die Seite neu und prüfe ihn noch einmal.":
    "Der Termin wurde inzwischen geändert. Bitte laden Sie die Seite neu und prüfen Sie ihn noch einmal.",
  "Der Text enthält Begriffe, die nicht zu einem Gartenauftrag passen. Bitte beschreibe nur die Gartenarbeit.":
    "Der Text enthält Begriffe, die nicht zu einem Gartenauftrag passen. Bitte beschreiben Sie nur die Gartenarbeit.",
  "Der Titel ergibt keinen Sinn. Bitte beschreibe kurz, was gemacht werden soll.":
    "Der Titel ergibt keinen Sinn. Bitte beschreiben Sie kurz, was gemacht werden soll.",
  "Der Titel ergibt keinen Sinn. Bitte beschreibe kurz, was gemacht werden soll. Beispiel: „{example}“.":
    "Der Titel ergibt keinen Sinn. Bitte beschreiben Sie kurz, was gemacht werden soll. Beispiel: „{example}“.",
  "Die Arbeit ist erledigt. Bezahle den Helfer direkt und bestätige das hier.":
    "Die Arbeit ist erledigt. Bezahlen Sie den Helfer direkt und bestätigen Sie das hier.",
  "Die Beschreibung ergibt keinen Sinn. Bitte beschreibe den Auftrag in ganzen Sätzen.":
    "Die Beschreibung ergibt keinen Sinn. Bitte beschreiben Sie den Auftrag in ganzen Sätzen.",
  "Die Buchung wurde deshalb abgebrochen. Du kannst einen anderen Helfer buchen.":
    "Die Buchung wurde deshalb abgebrochen. Sie können einen anderen Helfer buchen.",
  "Die E-Mail der Eltern kann nach der Einreichung nicht mehr selbst geändert werden. Bitte wende dich an den Support.":
    "Die E-Mail der Eltern kann nach der Einreichung nicht mehr selbst geändert werden. Bitte wenden Sie sich an den Support.",
  "Die Hausnummer ist ungültig. Bitte gib Straße und Hausnummer an.":
    "Die Hausnummer ist ungültig. Bitte geben Sie Straße und Hausnummer an.",
  "Die Hausnummer ist ungültig. Bitte gib Straße und Hausnummer an. Beispiel: „{example}“.":
    "Die Hausnummer ist ungültig. Bitte geben Sie Straße und Hausnummer an. Beispiel: „{example}“.",
  "Die Seite konnte nicht geladen werden. Bitte versuche es noch einmal.":
    "Die Seite konnte nicht geladen werden. Bitte versuchen Sie es noch einmal.",
  "Die Straße sieht nicht wie ein echter Straßenname aus. Bitte schreibe sie vollständig aus.":
    "Die Straße sieht nicht wie ein echter Straßenname aus. Bitte schreiben Sie sie vollständig aus.",
  "Die Straße sieht nicht wie ein echter Straßenname aus. Bitte schreibe sie vollständig aus. Beispiel: „{example}“.":
    "Die Straße sieht nicht wie ein echter Straßenname aus. Bitte schreiben Sie sie vollständig aus. Beispiel: „{example}“.",
  "Die Verknüpfung mit deinem Eltern-Konto wurde beendet":
    "Die Verknüpfung mit Ihrem Eltern-Konto wurde beendet",
  "Die Zustimmung deiner Eltern fehlt": "Die Zustimmung Ihrer Eltern fehlt",
  "Diese Blockierung dient deinem Schutz. Nur deine Eltern oder das GreenMatch-Team können sie aufheben.":
    "Diese Blockierung dient Ihrem Schutz. Nur Ihre Eltern oder das GreenMatch-Team können sie aufheben.",
  "Diese Person hat schon ein geprüftes Konto. Ist es wirklich jemand anderes, setze den Haken unten.":
    "Diese Person hat schon ein geprüftes Konto. Ist es wirklich jemand anderes, setzen Sie den Haken unten.",
  "Diese Person unter 18 kannst du derzeit nicht buchen.":
    "Diese Person unter 18 können Sie derzeit nicht buchen.",
  "Diese Tätigkeit ist mit ausdrücklicher Zustimmung der Eltern möglich – nur bei leichter Handarbeit (bei Heckenschnitt: niedrige Hecke ohne Leiter, ca. bis 1,5 m, Handschere oder leichte Akku-/Elektro-Heckenschere). Nennst du in Titel oder Beschreibung ein sehr gefährliches Gerät (z. B. Motor-/Kettensäge, Bagger) oder eine Leiter, wird der Auftrag Jugendlichen nicht angezeigt.":
    "Diese Tätigkeit ist mit ausdrücklicher Zustimmung der Eltern möglich – nur bei leichter Handarbeit (bei Heckenschnitt: niedrige Hecke ohne Leiter, ca. bis 1,5 m, Handschere oder leichte Akku-/Elektro-Heckenschere). Nennen Sie in Titel oder Beschreibung ein sehr gefährliches Gerät (z. B. Motor-/Kettensäge, Bagger) oder eine Leiter, wird der Auftrag Jugendlichen nicht angezeigt.",
  "Diese Verhandlung ist zurzeit nicht möglich. Bei Fragen hilft dir das GreenMatch-Team.":
    "Diese Verhandlung ist zurzeit nicht möglich. Bei Fragen hilft Ihnen das GreenMatch-Team.",
  "Diesen Auftrag hast du an dieser Adresse schon veröffentlicht.":
    "Diesen Auftrag haben Sie an dieser Adresse schon veröffentlicht.",
  "Diesen Auftrag hast du an dieser Adresse schon veröffentlicht. Bitte nutze den vorhandenen Auftrag.":
    "Diesen Auftrag haben Sie an dieser Adresse schon veröffentlicht. Bitte nutzen Sie den vorhandenen Auftrag.",
  "Dieser Auftrag ist nicht möglich: Einer von euch hat den anderen blockiert.":
    "Dieser Auftrag ist nicht möglich: Einer von Ihnen hat den anderen blockiert.",
  "Dieser Auftrag ist zurzeit nicht möglich. Bitte wende dich an das GreenMatch-Team.":
    "Dieser Auftrag ist zurzeit nicht möglich. Bitte wenden Sie sich an das GreenMatch-Team.",
  "Dieser Chat ist zurzeit angehalten. Bitte wende dich an das GreenMatch-Team.":
    "Dieser Chat ist zurzeit angehalten. Bitte wenden Sie sich an das GreenMatch-Team.",
  "Dieser Helfer ist für dich nicht buchbar.":
    "Dieser Helfer ist für Sie nicht buchbar.",
  "Dieser Vorschlag gilt nicht mehr. Bitte lade die Seite neu.":
    "Dieser Vorschlag gilt nicht mehr. Bitte laden Sie die Seite neu.",
  "Dieses Angebot ist nicht (mehr) buchbar. Bitte lade die Seite neu.":
    "Dieses Angebot ist nicht (mehr) buchbar. Bitte laden Sie die Seite neu.",
  "Dieses Passwort ist zu unsicher. Nimm mindestens {n} Zeichen und nichts, was leicht zu erraten ist.":
    "Dieses Passwort ist zu unsicher. Nehmen Sie mindestens {n} Zeichen und nichts, was leicht zu erraten ist.",
  "Dir fehlt noch ein Eltern-Konto. Deine Eltern müssen es anlegen (Profil → Verifizierung), bevor du Aufträge annehmen kannst.":
    "Ihnen fehlt noch ein Eltern-Konto. Ihre Eltern müssen es anlegen (Profil → Verifizierung), bevor Sie Aufträge annehmen können.",
  "Dir fehlt noch ein Eltern-Konto. Deine Eltern müssen es anlegen (Profil → Verifizierung).":
    "Ihnen fehlt noch ein Eltern-Konto. Ihre Eltern müssen es anlegen (Profil → Verifizierung).",
  "Du bist freigeschaltet": "Sie sind freigeschaltet",
  "Du bist freigeschaltet und kannst jetzt bieten.":
    "Sie sind freigeschaltet und können jetzt bieten.",
  "Du bist jetzt volljährig": "Sie sind jetzt volljährig",
  "Du bist schon 18 oder älter. Bitte wähle „Nachbar 18+“.":
    "Sie sind schon 18 oder älter. Bitte wählen Sie „Nachbar 18+“.",
  "Du bist verifiziert": "Sie sind verifiziert",
  "Du hast auf diesen Auftrag schon ein Gebot abgegeben. Es wartet auf die Antwort des Kunden.":
    "Sie haben auf diesen Auftrag schon ein Gebot abgegeben. Es wartet auf die Antwort des Kunden.",
  "Du hast bereits ein Gegenangebot gemacht. Jetzt ist der Helfer dran.":
    "Sie haben bereits ein Gegenangebot gemacht. Jetzt ist der Helfer dran.",
  "Du hast dem Helfer ein Gegenangebot gemacht. Er muss es erst annehmen oder darauf antworten.":
    "Sie haben dem Helfer ein Gegenangebot gemacht. Er muss es erst annehmen oder darauf antworten.",
  "Du hast den Urlaubsmodus aktiviert und kannst aktuell keine Gebote abgeben.":
    "Sie haben den Urlaubsmodus aktiviert und können aktuell keine Gebote abgeben.",
  "Du hast die Auktion gewonnen": "Sie haben die Auktion gewonnen",
  "Du hast ein Gegenangebot erhalten": "Sie haben ein Gegenangebot erhalten",
  "Du hast ein neues Gebot erhalten": "Sie haben ein neues Gebot erhalten",
  "Du hast für dieses Angebot schon einen offenen Preisvorschlag. Du findest ihn unter „Angebote von Helfern“ bei „Meine Preisvorschläge“.":
    "Sie haben für dieses Angebot schon einen offenen Preisvorschlag. Sie finden ihn unter „Angebote von Helfern“ bei „Meine Preisvorschläge“.",
  "Du hast heute schon sehr viele Aufträge veröffentlicht. Bitte versuche es morgen erneut.":
    "Sie haben heute schon sehr viele Aufträge veröffentlicht. Bitte versuchen Sie es morgen erneut.",
  "Du hast heute schon sehr viele Meldungen abgeschickt. Bitte wende dich direkt an das GreenMatch-Team. Bei Gefahr: Notruf 112.":
    "Sie haben heute schon sehr viele Meldungen abgeschickt. Bitte wenden Sie sich direkt an das GreenMatch-Team. Bei Gefahr: Notruf 112.",
  "Du hast in der letzten Stunde schon mehrere Aufträge veröffentlicht. Bitte warte etwas, bevor du den nächsten einstellst.":
    "Sie haben in der letzten Stunde schon mehrere Aufträge veröffentlicht. Bitte warten Sie etwas, bevor Sie den nächsten einstellen.",
  "Du hast in kurzer Zeit viele Meldungen gesendet. Bitte versuche es später erneut oder wende dich an den Support.":
    "Sie haben in kurzer Zeit viele Meldungen gesendet. Bitte versuchen Sie es später erneut oder wenden Sie sich an den Support.",
  "Du hast dein Passwort vergessen? Tippe auf den Knopf und lege ein neues fest.":
    "Sie haben Ihr Passwort vergessen? Tippen Sie auf den Knopf und legen Sie ein neues fest.",
  "Der Link gilt nur kurz und nur einmal. Hast du mehrere E-Mails bekommen, funktioniert nur der Link aus der neuesten.":
    "Der Link gilt nur kurz und nur einmal. Haben Sie mehrere E-Mails bekommen, funktioniert nur der Link aus der neuesten.",
  "Du hast das nicht angefordert? Dann musst du nichts tun, dein Passwort bleibt unverändert.":
    "Sie haben das nicht angefordert? Dann müssen Sie nichts tun, Ihr Passwort bleibt unverändert.",
  "Du hast schon {n} offene Aufträge. Bitte schließe oder storniere einen, bevor du einen neuen veröffentlichst.":
    "Sie haben schon {n} offene Aufträge. Bitte schließen oder stornieren Sie einen, bevor Sie einen neuen veröffentlichen.",
  "Du hast zu viele Einladungen verschickt. Bitte versuche es später erneut.":
    "Sie haben zu viele Einladungen verschickt. Bitte versuchen Sie es später erneut.",
  "Du hältst das für falsch? Dann antworte innerhalb von 6 Monaten auf diese E-Mail oder schreib an {email}. Der Widerspruch ist kostenlos, und wir entscheiden neu. Du kannst dich auch an ein Gericht wenden.":
    "Sie halten das für falsch? Dann antworten Sie innerhalb von 6 Monaten auf diese E-Mail oder schreiben Sie an {email}. Der Widerspruch ist kostenlos, und wir entscheiden neu. Sie können sich auch an ein Gericht wenden.",
  "Du kannst dein eigenes Angebot nicht buchen.":
    "Sie können Ihr eigenes Angebot nicht buchen.",
  "Du kannst dein eigenes Konto nicht sperren.":
    "Sie können Ihr eigenes Konto nicht sperren.",
  "Du kannst dich nicht selbst blockieren.":
    "Sie können sich nicht selbst blockieren.",
  "Du kannst dich nicht selbst buchen.": "Sie können sich nicht selbst buchen.",
  "Du kannst dich nicht selbst melden.": "Sie können sich nicht selbst melden.",
  "Du kannst eine neue Kopie hochladen. Die alte Kopie wurde gelöscht.":
    "Sie können eine neue Kopie hochladen. Die alte Kopie wurde gelöscht.",
  "Du kannst höchstens 100 Sperrzeiten anlegen.":
    "Sie können höchstens 100 Sperrzeiten anlegen.",
  "Du kannst jetzt bieten.": "Sie können jetzt bieten.",
  "Du kannst nicht auf deinen eigenen Auftrag bieten.":
    "Sie können nicht auf Ihren eigenen Auftrag bieten.",
  "Du kannst nicht mit dir selbst chatten.":
    "Sie können nicht mit sich selbst chatten.",
  "Ein Chat ist für dich gesperrt":
    "Ein Chat ist für Sie gesperrt",
  "Unser System hat automatisch eine Sperre gesetzt, weil du in einem Chat zehnmal private Kontaktdaten geschickt hast. Du kannst in diesem Chat und in Chats mit Jugendlichen nicht mehr schreiben. Das regelt Abschnitt 10 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Unser System hat automatisch eine Sperre gesetzt, weil Sie in einem Chat zehnmal private Kontaktdaten geschickt haben. Sie können in diesem Chat und in Chats mit Jugendlichen nicht mehr schreiben. Das regelt Abschnitt 10 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Du kannst in diesem Chat nicht mehr schreiben, weil du hier zu oft Kontaktdaten geschickt hast.":
    "Sie können in diesem Chat nicht mehr schreiben, weil Sie hier zu oft Kontaktdaten geschickt haben.",
  "Du kannst Jugendlichen derzeit nicht schreiben, weil du in einem anderen Chat zu oft Kontaktdaten geschickt hast.":
    "Sie können Jugendlichen derzeit nicht schreiben, weil Sie in einem anderen Chat zu oft Kontaktdaten geschickt haben.",
  "Du kannst vorerst keine Nachrichten senden":
    "Sie können vorerst keine Nachrichten senden",
  "Du kannst wieder bieten.": "Sie können wieder bieten.",
  "Du sendest sehr schnell. Bitte warte einen Moment.":
    "Sie senden sehr schnell. Bitte warten Sie einen Moment.",
  "Der Code stimmt nicht. Bitte nimm den Code, der gerade in der App steht.":
    "Der Code stimmt nicht. Bitte nehmen Sie den Code, der gerade in der App steht.",
  "Dieses Handy ist nicht mehr eingerichtet. Bitte lade die Seite neu.":
    "Dieses Handy ist nicht mehr eingerichtet. Bitte laden Sie die Seite neu.",
  "E-Mail-Adresse oder Passwort stimmt nicht. Bitte versuche es noch einmal.":
    "E-Mail-Adresse oder Passwort stimmt nicht. Bitte versuchen Sie es noch einmal.",
  "Ein Kunde möchte dich direkt für „{title}“ buchen ({when}). Bitte bestätige oder lehne die Anfrage ab.":
    "Ein Kunde möchte Sie direkt für „{title}“ buchen ({when}). Bitte bestätigen Sie die Anfrage oder lehnen Sie sie ab.",
  "Ein Kunde möchte dich für „{title}“ buchen.":
    "Ein Kunde möchte Sie für „{title}“ buchen.",
  "Ein Kunde möchte „{title}“ bei dir buchen ({when}). Bitte bestätige oder lehne die Anfrage ab.":
    "Ein Kunde möchte „{title}“ bei Ihnen buchen ({when}). Bitte bestätigen Sie die Anfrage oder lehnen Sie sie ab.",
  "Ein Postfach oder eine Packstation ist keine Einsatzadresse. Bitte gib die Straße und Hausnummer an, an der gearbeitet wird.":
    "Ein Postfach oder eine Packstation ist keine Einsatzadresse. Bitte geben Sie die Straße und Hausnummer an, an der gearbeitet wird.",
  "Ein Postfach oder eine Packstation ist keine Einsatzadresse. Bitte gib die Straße und Hausnummer an, an der gearbeitet wird. Beispiel: „{example}“.":
    "Ein Postfach oder eine Packstation ist keine Einsatzadresse. Bitte geben Sie die Straße und Hausnummer an, an der gearbeitet wird. Beispiel: „{example}“.",
  "Ein Schritt fehlt noch, bevor dein Kind Aufträge annehmen kann: Zeig uns deinen Ausweis einmal kurz per Videogespräch oder vor Ort. Wir melden uns bei dir mit einem Termin.":
    "Ein Schritt fehlt noch, bevor Ihr Kind Aufträge annehmen kann: Zeigen Sie uns Ihren Ausweis einmal kurz per Videogespräch oder vor Ort. Wir melden uns bei Ihnen mit einem Termin.",
  "Ein laufender Auftrag eines Jugendlichen kann nicht mehr geändert werden. Bitte brich ihn ab und erstelle einen neuen.":
    "Ein laufender Auftrag eines Jugendlichen kann nicht mehr geändert werden. Bitte brechen Sie ihn ab und erstellen Sie einen neuen.",
  "Einwilligung deiner Eltern liegt vor": "Einwilligung Ihrer Eltern liegt vor",
  "Es fehlt die Hausnummer. Bitte gib Straße und Hausnummer an.":
    "Es fehlt die Hausnummer. Bitte geben Sie Straße und Hausnummer an.",
  "Es fehlt die Hausnummer. Bitte gib Straße und Hausnummer an. Beispiel: „{example}“.":
    "Es fehlt die Hausnummer. Bitte geben Sie Straße und Hausnummer an. Beispiel: „{example}“.",
  "Es ist keine E-Mail-Adresse deiner Eltern hinterlegt.":
    "Es ist keine E-Mail-Adresse Ihrer Eltern hinterlegt.",
  "Euer Auftrag steht": "Ihr Auftrag steht",
  "Für die Freigabe deiner Eltern muss der Ort (Adresse oder PLZ) feststehen. Bitte klärt ihn mit dem Auftraggeber.":
    "Für die Freigabe Ihrer Eltern muss der Ort (Adresse oder PLZ) feststehen. Bitte klären Sie ihn mit dem Auftraggeber.",
  "Für die Freigabe deiner Eltern muss der Termin (Datum und Uhrzeit) feststehen. Bitte klärt ihn mit dem Auftraggeber.":
    "Für die Freigabe Ihrer Eltern muss der Termin (Datum und Uhrzeit) feststehen. Bitte klären Sie ihn mit dem Auftraggeber.",
  "Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte melde dich an oder setze dein Passwort zurück.":
    "Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte melden Sie sich an oder setzen Sie Ihr Passwort zurück.",
  "Für dieses Konto musst du mindestens 18 Jahre alt sein. Zwischen 13 und 17 wähle bitte das Jugend-Konto.":
    "Für dieses Konto müssen Sie mindestens 18 Jahre alt sein. Zwischen 13 und 17 wählen Sie bitte das Jugend-Konto.",
  "Für ein Helfer-Konto musst du mindestens 13 Jahre alt sein. Bitte prüfe dein Geburtsdatum.":
    "Für ein Helfer-Konto müssen Sie mindestens 13 Jahre alt sein. Bitte prüfen Sie Ihr Geburtsdatum.",
  "Für „{title}“ bietet dir der Helfer {amount} an. Du kannst annehmen oder absagen.":
    "Für „{title}“ bietet Ihnen der Helfer {amount} an. Sie können annehmen oder absagen.",
  "Für „{title}“ gab es kein gültiges Gebot. Du kannst das Angebot neu einstellen.":
    "Für „{title}“ gab es kein gültiges Gebot. Sie können das Angebot neu einstellen.",
  "Für „{title}“ liegt die Freigabe vor. Du kannst den Auftrag jetzt annehmen.":
    "Für „{title}“ liegt die Freigabe vor. Sie können den Auftrag jetzt annehmen.",
  "Für „{title}“ liegt leider keine Freigabe der Eltern des jugendlichen Helfers vor. Dein Auftrag ist wieder offen, andere Helfer können dir ein Gebot machen.":
    "Für „{title}“ liegt leider keine Freigabe der Eltern des jugendlichen Helfers vor. Ihr Auftrag ist wieder offen, andere Helfer können Ihnen ein Gebot machen.",
  "Für „{title}“ liegt leider keine Freigabe der Eltern des jugendlichen Helfers vor. Die Buchung wurde deshalb abgebrochen. Du kannst einen anderen Helfer buchen.":
    "Für „{title}“ liegt leider keine Freigabe der Eltern des jugendlichen Helfers vor. Die Buchung wurde deshalb abgebrochen. Sie können einen anderen Helfer buchen.",
  "Für „{title}“ wurde dein Mindestpreis nicht erreicht. Du kannst das Angebot neu einstellen.":
    "Für „{title}“ wurde Ihr Mindestpreis nicht erreicht. Sie können das Angebot neu einstellen.",
  "Für „{title}“ wurde {when} vorgeschlagen. Du kannst annehmen oder ablehnen. Bis dahin gilt der bisherige Termin.":
    "Für „{title}“ wurde {when} vorgeschlagen. Sie können annehmen oder ablehnen. Bis dahin gilt der bisherige Termin.",
  "Gewerblicher Anbieter (eigene Angabe). Für den Vertrag gelten die Verbraucherschutzvorschriften, zum Beispiel das Widerrufsrecht. Den Vertrag schließt du mit dem Anbieter, nicht mit GreenMatch.":
    "Gewerblicher Anbieter (eigene Angabe). Für den Vertrag gelten die Verbraucherschutzvorschriften, zum Beispiel das Widerrufsrecht. Den Vertrag schließen Sie mit dem Anbieter, nicht mit GreenMatch.",
  "GreenMatch bietet keine Versicherung an. Klärt vorher, welche Haftpflicht greift.":
    "GreenMatch bietet keine Versicherung an. Klären Sie vorher miteinander, welche Haftpflicht greift.",
  "GreenMatch wird gerade gewartet. Bitte versuche es in Kürze noch einmal.":
    "GreenMatch wird gerade gewartet. Bitte versuchen Sie es in Kürze noch einmal.",
  "Hat dir ein Angebot gemacht": "Hat Ihnen ein Angebot gemacht",
  "Hat dir geschrieben": "Hat Ihnen geschrieben",
  "Hat dir schon geholfen": "Hat Ihnen schon geholfen",
  "Helfer können Angebote machen. Du wirst benachrichtigt.":
    "Helfer können Angebote machen. Sie werden benachrichtigt.",
  "Ihr habt euch geschrieben": "Sie haben einander geschrieben",
  "Ist die Arbeit erledigt? Dann bezahle den Helfer direkt und schließe den Auftrag ab.":
    "Ist die Arbeit erledigt? Dann bezahlen Sie den Helfer direkt und schließen Sie den Auftrag ab.",
  "Jemand schlägt dir {amount} für „{title}“ vor.":
    "Jemand schlägt Ihnen {amount} für „{title}“ vor.",
  "Bitte bestätige zuerst die Sicherheitsprüfung.": "Bitte bestätigen Sie zuerst die Sicherheitsprüfung.",
  "Bitte setze hier kurz das Häkchen.": "Bitte setzen Sie hier kurz das Häkchen.",
  "Bitte lade zuerst die Sicherheitsprüfung neu.": "Bitte laden Sie zuerst die Sicherheitsprüfung neu.",
  "Die Sicherheitsprüfung ist abgelaufen. Bitte bestätige sie noch einmal.":
    "Die Sicherheitsprüfung ist abgelaufen. Bitte bestätigen Sie sie noch einmal.",
  "Die Sicherheitsprüfung dauert gerade zu lange. Bitte versuche es noch einmal.":
    "Die Sicherheitsprüfung dauert gerade zu lange. Bitte versuchen Sie es noch einmal.",
  "Die Sicherheitsprüfung lädt nicht. Bitte prüfe deine Internetverbindung oder schalte einen Werbeblocker kurz aus.":
    "Die Sicherheitsprüfung lädt nicht. Bitte prüfen Sie Ihre Internetverbindung oder schalten Sie einen Werbeblocker kurz aus.",
  "Die Sicherheitsprüfung hat nicht geklappt. Bitte versuche es noch einmal.":
    "Die Sicherheitsprüfung hat nicht geklappt. Bitte versuchen Sie es noch einmal.",
  "Die Sicherheitsprüfung ist gerade nicht erreichbar. Bitte versuche es in ein paar Minuten noch einmal.":
    "Die Sicherheitsprüfung ist gerade nicht erreichbar. Bitte versuchen Sie es in ein paar Minuten noch einmal.",
  "Keine Verbindung. Bitte prüfe deine Internetverbindung und versuche es noch einmal.":
    "Keine Verbindung. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es noch einmal.",
  "Klärt vor Beginn, welche Haftpflicht greift und ob die Hilfe als Minijob angemeldet werden muss.":
    "Klären Sie vor Beginn miteinander, welche Haftpflicht greift und ob die Hilfe als Minijob angemeldet werden muss.",
  "Mit einem Jugend-Konto kannst du keine Aufträge vergeben.":
    "Mit einem Jugend-Konto können Sie keine Aufträge vergeben.",
  "Möchtest du Jugendliche beauftragen? Dann zeig uns deinen Ausweis einmal kurz per Videogespräch oder vor Ort. Schreib uns dafür eine E-Mail.":
    "Möchten Sie Jugendliche beauftragen? Dann zeigen Sie uns Ihren Ausweis einmal kurz per Videogespräch oder vor Ort. Schreiben Sie uns dafür eine E-Mail.",
  "Nach der Arbeit bezahlt dich der Auftraggeber direkt und schließt den Auftrag ab.":
    "Nach der Arbeit bezahlt Sie der Auftraggeber direkt und schließt den Auftrag ab.",
  "Nachricht nicht möglich: Einer von euch hat den anderen blockiert.":
    "Nachricht nicht möglich: Einer von Ihnen hat den anderen blockiert.",
  "Neues Gebot für deinen Auftrag": "Neues Gebot für Ihren Auftrag",
  "Nimm die Anfrage an oder lehne sie ab. Die genaue Adresse siehst du nach deiner Zusage.":
    "Nehmen Sie die Anfrage an oder lehnen Sie sie ab. Die genaue Adresse sehen Sie nach Ihrer Zusage.",
  "Ohne Zustimmung kannst du keine Gebote abgeben.":
    "Ohne Zustimmung können Sie keine Gebote abgeben.",
  "Private Kontaktdaten (Telefonnummer, E-Mail, Messenger, Links) dürfen in Chats mit Jugendlichen nicht ausgetauscht werden. Bitte nutze die Plattform für die Kommunikation.":
    "Private Kontaktdaten (Telefonnummer, E-Mail, Messenger, Links) dürfen in Chats mit Jugendlichen nicht ausgetauscht werden. Bitte nutzen Sie die Plattform für die Kommunikation.",
  "Privater Anbieter (eigene Angabe). Die Vorschriften zum Verbraucherschutz, zum Beispiel das Widerrufsrecht, gelten für den Vertrag nicht. Den Vertrag schließt du mit dem Anbieter, nicht mit GreenMatch.":
    "Privater Anbieter (eigene Angabe). Die Vorschriften zum Verbraucherschutz, zum Beispiel das Widerrufsrecht, gelten für den Vertrag nicht. Den Vertrag schließen Sie mit dem Anbieter, nicht mit GreenMatch.",
  "Prüfe die Angebote und wähle einen Helfer.":
    "Prüfen Sie die Angebote und wählen Sie einen Helfer.",
  "Reiche jetzt die Unterlagen ein, falls noch nicht geschehen.":
    "Reichen Sie jetzt die Unterlagen ein, falls noch nicht geschehen.",
  "Sieh dir die Gebote an und antworte.":
    "Sehen Sie sich die Gebote an und antworten Sie.",
  "Ungültige Eingabe. Bitte prüfe deine Angaben.":
    "Ungültige Eingabe. Bitte prüfen Sie Ihre Angaben.",
  "Unser System hat automatisch eine Nachrichtensperre gesetzt, weil in einem Chat mit einer minderjährigen Person mehrfach private Kontaktdaten standen. Das verstößt gegen Abschnitt 7 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Unser System hat automatisch eine Nachrichtensperre gesetzt, weil in einem Chat mit einer minderjährigen Person mehrfach private Kontaktdaten standen. Das verstößt gegen Abschnitt 7 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Sie können innerhalb von 6 Monaten kostenlos widersprechen.",
  "Warte auf die Antwort des Auftraggebers.":
    "Warten Sie auf die Antwort des Auftraggebers.",
  "Wie wir mit deinen Daten umgehen, steht in der":
    "Wie wir mit Ihren Daten umgehen, steht in der",
  "Wir haben deine Ausweiskopie gelöscht":
    "Wir haben Ihre Ausweiskopie gelöscht",
  "Wir haben deine Eltern per E-Mail um Freigabe für diesen Auftrag gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, kannst du ihn annehmen.":
    "Wir haben Ihre Eltern per E-Mail um Freigabe für diesen Auftrag gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, können Sie ihn annehmen.",
  "Wir haben deine Eltern per E-Mail um Freigabe gebeten ({email}). Dein Angebot wird veröffentlicht, sobald sie im Eltern-Konto zustimmen.":
    "Wir haben Ihre Eltern per E-Mail um Freigabe gebeten ({email}). Ihr Angebot wird veröffentlicht, sobald sie im Eltern-Konto zustimmen.",
  "Wir haben deine Identitäts- und Altersdaten anhand deines Ausweises geprüft. Die hochgeladene Kopie wurde gelöscht; gespeichert bleiben nur Ergebnis, Prüfdatum und Prüfverfahren.":
    "Wir haben Ihre Identitäts- und Altersdaten anhand Ihres Ausweises geprüft. Die hochgeladene Kopie wurde gelöscht; gespeichert bleiben nur Ergebnis, Prüfdatum und Prüfverfahren.",
  "Wir haben deine Unterlagen geprüft. Du bist jetzt verifiziert und kannst bieten und Angebote einstellen. Für jeden einzelnen Auftrag fragen wir zusätzlich deine Eltern in ihrem Eltern-Konto.":
    "Wir haben Ihre Unterlagen geprüft. Sie sind jetzt verifiziert und können bieten und Angebote einstellen. Für jeden einzelnen Auftrag fragen wir zusätzlich Ihre Eltern in ihrem Eltern-Konto.",
  "Wir haben nur den Kontakt vermittelt. Für die Arbeit, die Sicherheit vor Ort, die Geräte und die Bezahlung seid ihr beide verantwortlich.":
    "Wir haben nur den Kontakt vermittelt. Für die Arbeit, die Sicherheit vor Ort, die Geräte und die Bezahlung sind Sie beide verantwortlich.",
  "Wir konnten deine Unterlagen leider nicht bestätigen. Grund: {reason}. Du kannst sie im Profil erneut einreichen.":
    "Wir konnten Ihre Unterlagen leider nicht bestätigen. Grund: {reason}. Sie können sie im Profil erneut einreichen.",
  "Wir konnten deine Unterlagen nicht innerhalb von {n} Tagen prüfen. Länger speichern wir Ausweiskopien nicht, deshalb haben wir sie gelöscht.":
    "Wir konnten Ihre Unterlagen nicht innerhalb von {n} Tagen prüfen. Länger speichern wir Ausweiskopien nicht, deshalb haben wir sie gelöscht.",
  "Wir konnten dich noch nicht verifizieren":
    "Wir konnten Sie noch nicht verifizieren",
  "Wir vermitteln nur den Kontakt. Für Arbeit, Sicherheit vor Ort und Bezahlung seid ihr beide verantwortlich.":
    "Wir vermitteln nur den Kontakt. Für Arbeit, Sicherheit vor Ort und Bezahlung sind Sie beide verantwortlich.",
  "Zu diesem Zeitpunkt gibt es schon einen anderen Termin. Bitte wähle eine andere Zeit.":
    "Zu diesem Zeitpunkt gibt es schon einen anderen Termin. Bitte wählen Sie eine andere Zeit.",
  "Zu viele Anfragen. Bitte versuche es in ein paar Minuten erneut.":
    "Zu viele Anfragen. Bitte versuchen Sie es in ein paar Minuten erneut.",
  "Zu viele Anfragen. Bitte versuche es in einer Stunde noch einmal.":
    "Zu viele Anfragen. Bitte versuchen Sie es in einer Stunde noch einmal.",
  "Zu viele Anfragen für heute. Bitte versuche es morgen noch einmal.":
    "Zu viele Anfragen für heute. Bitte versuchen Sie es morgen noch einmal.",
  "Du kannst höchstens {n} Aufträge pro Stunde veröffentlichen. Bitte versuche es in einer Stunde noch einmal.":
    "Sie können höchstens {n} Aufträge pro Stunde veröffentlichen. Bitte versuchen Sie es in einer Stunde noch einmal.",
  "Du kannst höchstens {n} Aufträge pro Tag veröffentlichen. Bitte versuche es morgen noch einmal.":
    "Sie können höchstens {n} Aufträge pro Tag veröffentlichen. Bitte versuchen Sie es morgen noch einmal.",
  "Zuerst musst du dich verifizieren (Profil → Verifizierung).":
    "Zuerst müssen Sie sich verifizieren (Profil → Verifizierung).",
  "Zum Veröffentlichen brauchst du zuerst die Zustimmung deiner Eltern (Profil → Verifizierung).":
    "Zum Veröffentlichen brauchen Sie zuerst die Zustimmung Ihrer Eltern (Profil → Verifizierung).",
  "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuche es später noch einmal.":
    "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuchen Sie es später noch einmal.",
  "dein Angebot": "Ihr Angebot",
  "dein Gebot": "Ihr Gebot",
  "{name} hat dir ein Angebot gemacht": "{name} hat Ihnen ein Angebot gemacht",
  "{name} hat dir geschrieben": "{name} hat Ihnen geschrieben",
  "{name} hat dir geschrieben ({context}).":
    "{name} hat Ihnen geschrieben ({context}).",
  "{name} hat dir geschrieben.": "{name} hat Ihnen geschrieben.",
  "{name} hat {amount} für deinen Auftrag „{title}“ geboten.":
    "{name} hat {amount} für Ihren Auftrag „{title}“ geboten.",
  "Überlegt sich deinen Preis": "Überlegt sich Ihren Preis",
  "„{title}“ ging für {amount} weg. Bitte bestätige den Auftrag.":
    "„{title}“ ging für {amount} weg. Bitte bestätigen Sie den Auftrag.",
  "„{title}“ wurde als abgeschlossen markiert. Der Auftraggeber hat bestätigt, dass er dich bezahlt hat. Stimmt das nicht, melde dich bitte bei uns.":
    "„{title}“ wurde als abgeschlossen markiert. Der Auftraggeber hat bestätigt, dass er Sie bezahlt hat. Stimmt das nicht, melden Sie sich bitte bei uns.",
  "„{title}“ wurde nicht freigegeben. Sprich am besten mit deinen Eltern darüber.":
    "„{title}“ wurde nicht freigegeben. Sprechen Sie am besten mit Ihren Eltern darüber.",
  "„{title}“ wurde nicht mehr freigegeben. Sprich am besten mit deinen Eltern darüber.":
    "„{title}“ wurde nicht mehr freigegeben. Sprechen Sie am besten mit Ihren Eltern darüber.",
  "„{title}“ wurde zum Sofortpreis gebucht. Bitte bestätige den Auftrag.":
    "„{title}“ wurde zum Sofortpreis gebucht. Bitte bestätigen Sie den Auftrag.",
  "„{title}“: keine Freigabe der Eltern. Dein Auftrag ist wieder offen, andere Helfer können dir ein Gebot machen.":
    "„{title}“: keine Freigabe der Eltern. Ihr Auftrag ist wieder offen, andere Helfer können Ihnen ein Gebot machen.",
  "„{title}“: keine Freigabe der Eltern. Die Buchung wurde deshalb abgebrochen. Du kannst einen anderen Helfer buchen.":
    "„{title}“: keine Freigabe der Eltern. Die Buchung wurde deshalb abgebrochen. Sie können einen anderen Helfer buchen.",
  "„{title}“: {when}. Passt das nicht, melde dich bitte im Chat.":
    "„{title}“: {when}. Passt das nicht, melden Sie sich bitte im Chat.",
};

/** Meldungen und E-Mails mit „Du“, wo sonst gesiezt wird (Eltern) */
export const MESSAGES_DU: Record<string, string> = {
  "2. Sich dort mit Ihrem eigenen Ausweis ausweisen.":
    "2. Dich dort mit deinem eigenen Ausweis ausweisen.",
  "3. Einverständniserklärung ausdrucken und unterschreiben. Ihr Kind lädt sie zusammen mit dem eigenen Ausweis hoch.":
    "3. Einverständniserklärung ausdrucken und unterschreiben. Dein Kind lädt sie zusammen mit dem eigenen Ausweis hoch.",
  "4. Unser Team prüft die Unterlagen – danach kann Ihr Kind Aufträge annehmen.":
    "4. Unser Team prüft die Unterlagen – danach kann dein Kind Aufträge annehmen.",
  "Alle Aufträge werden auf Jugendschutz geprüft. Ohne Ihre Freigabe kann kein Auftrag angenommen werden.":
    "Alle Aufträge werden auf Jugendschutz geprüft. Ohne deine Freigabe kann kein Auftrag angenommen werden.",
  "Auftrag für Ihr Kind automatisch freigegeben":
    "Auftrag für dein Kind automatisch freigegeben",
  "Auftragsfreigabe für Ihr Kind: {activity} ({when})":
    "Auftragsfreigabe für dein Kind: {activity} ({when})",
  "Bei Fragen wenden Sie sich bitte an das GreenMatch-Team. Bei akuter Gefahr: Notruf 112.":
    "Bei Fragen wende dich bitte an das GreenMatch-Team. Bei akuter Gefahr: Notruf 112.",
  "Bitte sprechen Sie mit Ihrem Kind. Im Eltern-Konto können Sie den Auftraggeber melden oder blockieren und das Konto pausieren. Bei akuter Gefahr: Notruf 112.":
    "Bitte sprich mit deinem Kind. Im Eltern-Konto kannst du den Auftraggeber melden oder blockieren und das Konto pausieren. Bei akuter Gefahr: Notruf 112.",
  "Das GreenMatch-Konto von Ihr Kind wurde eingeschränkt":
    "Das GreenMatch-Konto von deinem Kind wurde eingeschränkt",
  "Dauerfreigabe: Sie haben diesem Auftraggeber dauerhaft erlaubt, Aufträge für Ihr Kind zu vergeben.":
    "Dauerfreigabe: Du hast diesem Auftraggeber dauerhaft erlaubt, Aufträge für dein Kind zu vergeben.",
  "Der Auftrag entspricht dem Stand Ihrer ersten Freigabe (keine Verhandlung, nichts geändert).":
    "Der Auftrag entspricht dem Stand deiner ersten Freigabe (keine Verhandlung, nichts geändert).",
  "Der Auftrag wird nur angenommen, wenn Sie ihn ausdrücklich freigeben (Gültig für {n} Tage). Etwas stimmt nicht?":
    "Der Auftrag wird nur angenommen, wenn du ihn ausdrücklich freigibst (Gültig für {n} Tage). Etwas stimmt nicht?",
  "Der Auftrag „{title}“ wurde aus Sicherheitsgründen abgebrochen (von Ihrem Kind).":
    "Der Auftrag „{title}“ wurde aus Sicherheitsgründen abgebrochen (von deinem Kind).",
  "Der Auftraggeber hat das Gebot von Ihr Kind für „{title}“ abgelehnt.":
    "Der Auftraggeber hat das Gebot von deinem Kind für „{title}“ abgelehnt.",
  "Der Auftraggeber hat „{title}“ storniert (Helfer: Ihr Kind).":
    "Der Auftraggeber hat „{title}“ storniert (Helfer: dein Kind).",
  "Der Auftraggeber hat „{title}“ storniert (Helfer: Ihr Kind). Grund: {reason}":
    "Der Auftraggeber hat „{title}“ storniert (Helfer: dein Kind). Grund: {reason}",
  "Der Link ist {n} Tage gültig. Wenn Sie nicht zustimmen möchten, ignorieren Sie diese E-Mail einfach.":
    "Der Link ist {n} Tage gültig. Wenn du nicht zustimmen möchtest, ignoriere diese E-Mail einfach.",
  "Diese Nachricht dient nur Ihrer Information.":
    "Diese Nachricht dient nur deiner Information.",
  "Ein Auftrag Ihres Kindes wurde storniert":
    "Ein Auftrag deines Kindes wurde storniert",
  "Ein Gebot Ihres Kindes wurde abgelehnt":
    "Ein Gebot deines Kindes wurde abgelehnt",
  "Es passiert nichts, solange Sie nicht ausdrücklich zustimmen (Anfrage gültig für {n} Tage).":
    "Es passiert nichts, solange du nicht ausdrücklich zustimmst (Anfrage gültig für {n} Tage).",
  "Falls der Button nicht funktioniert, nutzen Sie diesen Link:":
    "Falls der Button nicht funktioniert, nutze diesen Link:",
  "Fragen? Antworten Sie einfach auf diese E-Mail oder schreiben Sie an":
    "Fragen? Antworte einfach auf diese E-Mail oder schreib an",
  "Hier legen Sie fest, wo Sie nicht mehr gefragt werden möchten. Sie bekommen dann nur eine Info-Mail. Uhrzeit- und Dauer-Regeln (08:00–18:00 Uhr, höchstens 2 Stunden) sowie gesperrte Tätigkeiten gelten immer weiter.":
    "Hier legst du fest, wo du nicht mehr gefragt werden möchtest. Du bekommst dann nur eine Info-Mail. Uhrzeit- und Dauer-Regeln (08:00–18:00 Uhr, höchstens 2 Stunden) sowie gesperrte Tätigkeiten gelten immer weiter.",
  "Höchstarbeitszeit und Uhrzeit prüft die Plattform automatisch; den Schulunterricht und die Eignung der Tätigkeit prüfen Sie bei jeder Freigabe. Bei akuter Gefahr: Notruf 112. Beratung für Kinder und Jugendliche: „Nummer gegen Kummer“, 116 111.":
    "Höchstarbeitszeit und Uhrzeit prüft die Plattform automatisch; den Schulunterricht und die Eignung der Tätigkeit prüfst du bei jeder Freigabe. Bei akuter Gefahr: Notruf 112. Beratung für Kinder und Jugendliche: „Nummer gegen Kummer“, 116 111.",
  "Ihr Kind": "Dein Kind",
  "Ihr Kind hat das Gebot für „{title}“ zurückgezogen.":
    "Dein Kind hat das Gebot für „{title}“ zurückgezogen.",
  "Ihr Kind hat die Buchungsanfrage für „{title}“ abgelehnt.":
    "Dein Kind hat die Buchungsanfrage für „{title}“ abgelehnt.",
  "Ihr Kind hat ein Gebot abgegeben (automatisch freigegeben)":
    "Dein Kind hat ein Gebot abgegeben (automatisch freigegeben)",
  "Ihr Kind hat ein Gebot zurückgezogen":
    "Dein Kind hat ein Gebot zurückgezogen",
  "Ihr Kind hat eine Buchungsanfrage abgelehnt":
    "Dein Kind hat eine Buchungsanfrage abgelehnt",
  "Ihr Kind hat einen Auftrag storniert":
    "Dein Kind hat einen Auftrag storniert",
  "Ihr Kind hat „{title}“ storniert.": "Dein Kind hat „{title}“ storniert.",
  "Ihr Kind hat „{title}“ storniert. Grund: {reason}":
    "Dein Kind hat „{title}“ storniert. Grund: {reason}",
  "Ihr Kind möchte bei GreenMatch Gartenhilfe anbieten – Ihre Zustimmung wird benötigt":
    "Dein Kind möchte bei GreenMatch Gartenhilfe anbieten – deine Zustimmung wird benötigt",
  "Ihr Kind möchte bei GreenMatch helfen – bitte Eltern-Konto anlegen (nur Passwort festlegen).":
    "Dein Kind möchte bei GreenMatch helfen – bitte Eltern-Konto anlegen (nur Passwort festlegen).",
  "Ihr Kind möchte ein Angebot veröffentlichen":
    "Dein Kind möchte ein Angebot veröffentlichen",
  "Ihr Kind möchte ein Gebot abgeben": "Dein Kind möchte ein Gebot abgeben",
  "Ihre nächsten Schritte:": "Deine nächsten Schritte:",
  "Keine Dauerfreigaben. Sie können sie bei einer Freigabe wählen („Wie soll es weitergehen?“) oder bei einem freigegebenen Auftrag („Für diesen Auftraggeber immer erlauben“).":
    "Keine Dauerfreigaben. Du kannst sie bei einer Freigabe wählen („Wie soll es weitergehen?“) oder bei einem freigegebenen Auftrag („Für diesen Auftraggeber immer erlauben“).",
  "Keine Reaktion gilt nicht als Zustimmung. Ändern sich Ort, Zeit, Tätigkeit, Auftraggeber oder andere wesentliche Bedingungen, ist eine neue Zustimmung nötig. Ihr Kind kann den Auftrag jederzeit abbrechen. Bei akuter Gefahr: Notruf 112.":
    "Keine Reaktion gilt nicht als Zustimmung. Ändern sich Ort, Zeit, Tätigkeit, Auftraggeber oder andere wesentliche Bedingungen, ist eine neue Zustimmung nötig. Dein Kind kann den Auftrag jederzeit abbrechen. Bei akuter Gefahr: Notruf 112.",
  "Konto Ihres Kindes eingeschränkt": "Konto deines Kindes eingeschränkt",
  "Müssen Sie bei": "Musst du bei",
  "Müssen Sie bei {name} jedes Mal neu freigeben?":
    "Musst du bei {name} jedes Mal neu freigeben?",
  "Sicherheitsabbruch: Ihr Kind – {title}":
    "Sicherheitsabbruch: Dein Kind – {title}",
  "Sicherheitsmeldung: Das Konto von Ihr Kind wurde vorsorglich pausiert":
    "Sicherheitsmeldung: Das Konto von deinem Kind wurde vorsorglich pausiert",
  "Sie erhalten diese E-Mail als registrierter Nutzer im Rahmen der GreenMatch-Funktionen.":
    "Du erhältst diese E-Mail als registrierter Nutzer im Rahmen der GreenMatch-Funktionen.",
  "Sie erhalten diese E-Mail, weil Ihr Kind Ihre Adresse bei GreenMatch angegeben hat. Wenn Sie das nicht erwartet haben, können Sie sie ignorieren.":
    "Du erhältst diese E-Mail, weil dein Kind deine Adresse bei GreenMatch angegeben hat. Wenn du das nicht erwartet hast, kannst du sie ignorieren.",
  "Sie erhalten diese E-Mail, weil Ihr Kind bei GreenMatch mit Ihrem Eltern-Konto verknüpft ist.":
    "Du erhältst diese E-Mail, weil dein Kind bei GreenMatch mit deinem Eltern-Konto verknüpft ist.",
  "Sie haben diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.":
    "Du hast diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.",
  "Sie haben für diesen Auftrag festgelegt, dass Sie nicht mehr gefragt werden möchten.":
    "Du hast für diesen Auftrag festgelegt, dass du nicht mehr gefragt werden möchtest.",
  "Sie können": "Du kannst",
  "Sie können {name} dauerhaft erlauben, Aufträge für {child} zu vergeben. Sie werden dann nur noch per E-Mail informiert und können es jederzeit widerrufen.":
    "Du kannst {name} dauerhaft erlauben, Aufträge für {child} zu vergeben. Du wirst dann nur noch per E-Mail informiert und kannst es jederzeit widerrufen.",
  "Sie müssen nichts tun. Wenn Sie das nicht möchten, können Sie die Dauerfreigabe im Eltern-Konto jederzeit widerrufen.":
    "Du musst nichts tun. Wenn du das nicht möchtest, kannst du die Dauerfreigabe im Eltern-Konto jederzeit widerrufen.",
  "Sie sehen Ort, Zeit, Auftraggeber und Art der Tätigkeit, geben jeden Auftrag einzeln frei und können das Konto jederzeit pausieren sowie Personen melden oder blockieren.":
    "Du siehst Ort, Zeit, Auftraggeber und Art der Tätigkeit, gibst jeden Auftrag einzeln frei und kannst das Konto jederzeit pausieren sowie Personen melden oder blockieren.",
  "Wenn Sie dem Auftraggeber vertrauen, können Sie im Eltern-Konto festlegen, bei diesem Auftrag oder bei allen Aufträgen dieses Auftraggebers nicht mehr gefragt zu werden.":
    "Wenn du dem Auftraggeber vertraust, kannst du im Eltern-Konto festlegen, bei diesem Auftrag oder bei allen Aufträgen dieses Auftraggebers nicht mehr gefragt zu werden.",
  "Wir haben das Konto vorsorglich pausiert, neue Aufträge sind nicht möglich. Unser Team prüft die Meldung. Sie können die Pause im Eltern-Konto nach Rücksprache mit Ihrem Kind aufheben.":
    "Wir haben das Konto vorsorglich pausiert, neue Aufträge sind nicht möglich. Unser Team prüft die Meldung. Du kannst die Pause im Eltern-Konto nach Rücksprache mit deinem Kind aufheben.",
  "Zustimmung zu einem Gartenauftrag für Ihr Kind erforderlich":
    "Zustimmung zu einem Gartenauftrag für dein Kind erforderlich",
  "hat ein Gebot auf einen Auftrag abgegeben. Dauerfreigabe: Sie haben diesem Auftraggeber dauerhaft erlaubt, Aufträge für Ihr Kind zu vergeben.":
    "hat ein Gebot auf einen Auftrag abgegeben. Dauerfreigabe: Du hast diesem Auftraggeber dauerhaft erlaubt, Aufträge für dein Kind zu vergeben.",
  "hat ein Gebot auf einen Auftrag abgegeben. Der Auftrag entspricht dem Stand Ihrer ersten Freigabe (keine Verhandlung, nichts geändert).":
    "hat ein Gebot auf einen Auftrag abgegeben. Der Auftrag entspricht dem Stand deiner ersten Freigabe (keine Verhandlung, nichts geändert).",
  "hat ein Gebot auf einen Auftrag abgegeben. Sie haben diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.":
    "hat ein Gebot auf einen Auftrag abgegeben. Du hast diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.",
  "hat ein Gebot auf einen Auftrag abgegeben. Sie haben für diesen Auftrag festgelegt, dass Sie nicht mehr gefragt werden möchten.":
    "hat ein Gebot auf einen Auftrag abgegeben. Du hast für diesen Auftrag festgelegt, dass du nicht mehr gefragt werden möchtest.",
  "ist vereinbart und wurde automatisch freigegeben. Dauerfreigabe: Sie haben diesem Auftraggeber dauerhaft erlaubt, Aufträge für Ihr Kind zu vergeben.":
    "ist vereinbart und wurde automatisch freigegeben. Dauerfreigabe: Du hast diesem Auftraggeber dauerhaft erlaubt, Aufträge für dein Kind zu vergeben.",
  "ist vereinbart und wurde automatisch freigegeben. Der Auftrag entspricht dem Stand Ihrer ersten Freigabe (keine Verhandlung, nichts geändert).":
    "ist vereinbart und wurde automatisch freigegeben. Der Auftrag entspricht dem Stand deiner ersten Freigabe (keine Verhandlung, nichts geändert).",
  "ist vereinbart und wurde automatisch freigegeben. Sie haben diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.":
    "ist vereinbart und wurde automatisch freigegeben. Du hast diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.",
  "ist vereinbart und wurde automatisch freigegeben. Sie haben für diesen Auftrag festgelegt, dass Sie nicht mehr gefragt werden möchten.":
    "ist vereinbart und wurde automatisch freigegeben. Du hast für diesen Auftrag festgelegt, dass du nicht mehr gefragt werden möchtest.",
  "liegt folgende Auftragsanfrage vor. Als Erziehungsberechtigte/r bitten wir Sie, die Angaben gemeinsam mit Ihr Kind zu prüfen:":
    "liegt folgende Auftragsanfrage vor. Als Erziehungsberechtigte/r bitten wir dich, die Angaben gemeinsam mit deinem Kind zu prüfen:",
  "liegt folgende Auftragsanfrage vor. Als Erziehungsberechtigte/r bitten wir Sie, die Angaben gemeinsam mit {name} zu prüfen:":
    "liegt folgende Auftragsanfrage vor. Als Erziehungsberechtigte/r bitten wir dich, die Angaben gemeinsam mit {name} zu prüfen:",
  "möchte auf den folgenden Auftrag ein Gebot abgeben. Das Gebot wird erst abgegeben, wenn Sie es im Eltern-Konto freigeben. Danach fragen wir Sie nur noch einmal am Ende, falls noch verhandelt wird – im Eltern-Konto können Sie auch festlegen, nicht mehr gefragt zu werden. Bitte besprechen Sie es gemeinsam:":
    "möchte auf den folgenden Auftrag ein Gebot abgeben. Das Gebot wird erst abgegeben, wenn du es im Eltern-Konto freigibst. Danach fragen wir dich nur noch einmal am Ende, falls noch verhandelt wird – im Eltern-Konto kannst du auch festlegen, nicht mehr gefragt zu werden. Bitte besprecht es gemeinsam:",
  "möchte bei GreenMatch das folgende Angebot einstellen. Es wird erst veröffentlicht, wenn Sie es im Eltern-Konto freigeben. Bitte prüfen Sie die Angaben gemeinsam mit Ihrem Kind:":
    "möchte bei GreenMatch das folgende Angebot einstellen. Es wird erst veröffentlicht, wenn du es im Eltern-Konto freigibst. Bitte prüfe die Angaben gemeinsam mit deinem Kind:",
  "möchte über GreenMatch leichte Gartenarbeiten in der Nachbarschaft anbieten. Das ist für Jugendliche ab 13 Jahren nur mit Ihrer Zustimmung möglich.":
    "möchte über GreenMatch leichte Gartenarbeiten in der Nachbarschaft anbieten. Das ist für Jugendliche ab 13 Jahren nur mit deiner Zustimmung möglich.",
  "zu vergeben. Sie werden dann nur noch per E-Mail informiert und können es jederzeit widerrufen.":
    "zu vergeben. Du wirst dann nur noch per E-Mail informiert und kannst es jederzeit widerrufen.",
  "{name} möchte bei GreenMatch Gartenhilfe anbieten – Ihre Zustimmung wird benötigt":
    "{name} möchte bei GreenMatch Gartenhilfe anbieten – deine Zustimmung wird benötigt",
  "Über den Button unten gelangen Sie auf eine eigene Seite für Eltern. Ihre E-Mail-Adresse ist dort bereits eingetragen – Sie müssen nur noch Ihren Namen und ein Passwort festlegen. Das Eltern-Konto ist kostenlos.":
    "Über den Button unten gelangst du auf eine eigene Seite für Eltern. Deine E-Mail-Adresse ist dort bereits eingetragen – du musst nur noch deinen Namen und ein Passwort festlegen. Das Eltern-Konto ist kostenlos.",
};
