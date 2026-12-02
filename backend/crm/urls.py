from django.urls import path

from . import comm_views, csv_views, dashboard_views, deal_views, task_views, views

urlpatterns = [
    path("dashboard/", dashboard_views.DashboardView.as_view()),
    path("customers/export/", csv_views.CustomerExport.as_view()),
    path("customers/import/", csv_views.CustomerImport.as_view()),
    path("customers/", views.CustomerListCreate.as_view()),
    path("customers/<str:pk>/timeline/", comm_views.CustomerTimeline.as_view()),
    path("customers/<str:pk>/", views.CustomerDetail.as_view()),
    path("leads/export/", csv_views.LeadExport.as_view()),
    path("leads/import/", csv_views.LeadImport.as_view()),
    path("leads/", views.LeadListCreate.as_view()),
    path("leads/<str:pk>/", views.LeadDetail.as_view()),
    path("leads/<str:pk>/convert/", views.LeadConvert.as_view()),
    path("pipelines/", deal_views.PipelineListCreate.as_view()),
    path("deals/", deal_views.DealListCreate.as_view()),
    path("deals/<str:pk>/", deal_views.DealDetail.as_view()),
    path("deals/<str:pk>/move/", deal_views.DealMove.as_view()),
    path("communications/", comm_views.CommunicationListCreate.as_view()),
    path("communications/<str:pk>/", comm_views.CommunicationDetail.as_view()),
    path("tasks/", task_views.TaskListCreate.as_view()),
    path("tasks/<str:pk>/complete/", task_views.TaskComplete.as_view()),
    path("tasks/<str:pk>/", task_views.TaskDetail.as_view()),
    path("team/", task_views.TeamList.as_view()),
    path("activities/", task_views.ActivityFeed.as_view()),
]