/**
 * app.js — ตัวควบคุมหลักสำหรับดึงข้อมูลและอัปเดต Dashboard
 */
(function () {
  const config = window.ALARM_CONFIG;
  const historyPageSize = 100;
  let allRows = [];
  let latestDate = null;
  let latestSnapshotKey = null;
  let isRefreshing = false;
  let historyPage = 0;
  let selectedSite = 'boiler';

  function getSelectedSiteName() {
    const site = config.sites.find(function (item) { return item.id === selectedSite; });
    return site ? site.name : selectedSite;
  }

  function getSelectedSiteCsvUrl() {
    const site = config.sites.find(function (item) { return item.id === selectedSite; });
    return site && site.csvUrl ? site.csvUrl : config.csvUrl;
  }

  function clearSelectedSiteData() {
    allRows = [];
    latestDate = null;
    historyPage = 0;
    document.getElementById('fromDate').value = '';
    document.getElementById('toDate').value = '';
    window.AlarmUI.clearLatestCard(getSelectedSiteName());
    window.AlarmUI.renderPressureChart([], config.alarmMinBar, config.normalMinBar);
    window.AlarmUI.renderHistoryTable([], config, 0, historyPageSize);
  }

  function renderSelectedRange(resetHistoryPage) {
    if (resetHistoryPage) historyPage = 0;
    const fromDate = document.getElementById('fromDate').value;
    const toDate = document.getElementById('toDate').value;
    const selectedRows = allRows.filter(function (row) {
      return row.site === selectedSite &&
        (!fromDate || row.date >= fromDate) &&
        (!toDate || row.date <= toDate);
    });

    window.AlarmUI.renderPressureChart(selectedRows, config.alarmMinBar, config.normalMinBar);
    historyPage = window.AlarmUI.renderHistoryTable(
      selectedRows,
      config,
      historyPage,
      historyPageSize
    );
  }

  async function refreshMonitor() {
    if (window.location.protocol === 'file:') {
      window.AlarmUI.showError('กรุณารัน server.ps1 แล้วเปิด http://127.0.0.1:8000');
      return;
    }
    if (isRefreshing) return;

    isRefreshing = true;
    try {
      const rows = await window.AlarmDataService.fetchCsvRows(
        getSelectedSiteCsvUrl(),
        config.sites,
        selectedSite
      );
      if (!rows.length) {
        latestSnapshotKey = JSON.stringify([selectedSite, 'no-data']);
        clearSelectedSiteData();
        return;
      }

      const selectedRows = rows.filter(function (row) { return row.site === selectedSite; });
      const latest = selectedRows.length ? selectedRows[selectedRows.length - 1] : null;
      const snapshotValue = latest ? JSON.stringify([latest.date, latest.time, latest.value, latest.unit]) : 'no-data';
      const snapshotKey = JSON.stringify([
        rows.length,
        selectedSite,
        snapshotValue
      ]);
      if (snapshotKey === latestSnapshotKey) return;

      const previousLatestDate = latestDate;
      latestSnapshotKey = snapshotKey;
      allRows = rows;
      if (latest) {
        window.AlarmUI.updateLatestCard(latest, config);
        window.AlarmUI.updateSiteLabels(getSelectedSiteName());
        window.AlarmUI.initializeDateRange(selectedRows[0].date, latest.date, previousLatestDate);
        latestDate = latest.date;
      } else {
        window.AlarmUI.clearLatestCard(getSelectedSiteName());
      }
      renderSelectedRange(false);
    } catch (error) {
      latestSnapshotKey = JSON.stringify([selectedSite, 'no-data']);
      clearSelectedSiteData();
    } finally {
      isRefreshing = false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.AlarmUI.initializeNotificationControls();

    document.getElementById('siteSelect').addEventListener('change', function (event) {
      selectedSite = event.target.value;
      latestSnapshotKey = null;
      latestDate = null;
      historyPage = 0;
      window.AlarmUI.updateSiteLabels(getSelectedSiteName());
      clearSelectedSiteData();
      refreshMonitor();
    });

    const refreshButton = document.getElementById('refreshBtn');
    if (refreshButton) refreshButton.addEventListener('click', refreshMonitor);
    window.AlarmUI.updateSiteLabels(getSelectedSiteName());
    document.getElementById('applyRangeBtn').addEventListener('click', function () {
      renderSelectedRange(true);
    });
    document.getElementById('prevHistoryBtn').addEventListener('click', function () {
      historyPage = Math.max(0, historyPage - 1);
      renderSelectedRange(false);
    });
    document.getElementById('nextHistoryBtn').addEventListener('click', function () {
      historyPage += 1;
      renderSelectedRange(false);
    });

    refreshMonitor();
    setInterval(refreshMonitor, config.refreshIntervalMs);
  });
})();
