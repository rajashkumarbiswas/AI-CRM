from django.urls import path

from . import csv_views, views

urlpatterns = [
    path("customers/export/", csv_views.CustomerExport.as_view()),
    path("customers/import/", csv_views.CustomerImport.as_view()),
    path("customers/", views.CustomerListCreate.as_view()),
    path("customers/<str:pk>/", views.CustomerDetail.as_view()),
    path("leads/export/", csv_views.LeadExport.as_view()),
    path("leads/import/", csv_views.LeadImport.as_view()),
    path("leads/", views.LeadListCreate.as_view()),
    path("leads/<str:pk>/", views.LeadDetail.as_view()),
    path("leads/<str:pk>/convert/", views.LeadConvert.as_view()),
]